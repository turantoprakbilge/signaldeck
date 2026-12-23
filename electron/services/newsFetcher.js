/**
 * Parallel News Fetcher & Clean Article Body Extractor
 * Sources:
 *  - Hacker News Front Page (Algolia JSON API)
 *  - TechCrunch AI (RSS 2.0)
 *  - The Verge AI (Atom)
 *  - Ars Technica Tech Lab (RSS 2.0)
 *  - Simon Willison (Atom)
 */

const crypto = require('crypto');

const FEEDS = [
  { key: 'hn', name: 'Hacker News', type: 'hn', url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=15' },
  { key: 'techcrunch', name: 'TechCrunch AI', type: 'rss', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { key: 'verge', name: 'The Verge AI', type: 'atom', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml' },
  { key: 'ars', name: 'Ars Technica', type: 'rss', url: 'https://feeds.arstechnica.com/arstechnica/technology-lab' },
  { key: 'simon', name: 'Simon Willison', type: 'atom', url: 'https://simonwillison.net/atom/everything/' }
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const MAX_ARTICLE_HTML_BYTES = 256 * 1024;

async function readTextCapped(res, maxBytes) {
  if (!maxBytes || !res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    return maxBytes && text.length > maxBytes ? text.slice(0, maxBytes) : text;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      const remaining = maxBytes - received;
      if (value.byteLength >= remaining) {
        chunks.push(value.subarray(0, remaining));
        received += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      received += value.byteLength;
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8').decode(merged);
}

async function fetchWithTimeout(url, timeoutMs = 12000, extraHeaders = {}, maxBytes = 0) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        ...extraHeaders
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await readTextCapped(res, maxBytes);
  } finally {
    clearTimeout(timer);
  }
}

function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…')
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&rdquo;|&ldquo;/g, '"');
}

function stripHtml(html) {
  if (!html) return '';
  return decodeEntities(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<form\b[^>]*>[\s\S]*?<\/form>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]).trim() : '';
}

function extractAtomLink(block) {
  // Prefer rel="alternate" link
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (alt) return decodeEntities(alt[1]).trim();
  const altRev = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i);
  if (altRev) return decodeEntities(altRev[1]).trim();
  const any = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return any ? decodeEntities(any[1]).trim() : '';
}

function makeArticleId(url, title) {
  const base = normalizeUrl(url) || String(title || '').toLowerCase().trim();
  return crypto.createHash('sha1').update(base).digest('hex').slice(0, 12);
}

function normalizeUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url.trim());
    u.hash = '';
    const dropParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'source', 'rss'];
    for (const p of dropParams) u.searchParams.delete(p);
    return u.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return String(url).trim().toLowerCase().replace(/\/$/, '');
  }
}

function resolveSafeImageUrl(raw, baseUrl) {
  if (!raw) return null;
  const cleaned = decodeEntities(String(raw)).trim();
  if (!cleaned || /^data:/i.test(cleaned)) return null;
  if (/\.svg(\?|$)/i.test(cleaned) || /1x1|pixel|spacer|tracking/i.test(cleaned)) return null;
  try {
    const resolved = baseUrl ? new URL(cleaned, baseUrl).toString() : new URL(cleaned).toString();
    return /^https?:\/\//i.test(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

function extractFeedImage(block, baseUrl) {
  // 1. media:content / media:thumbnail
  const media =
    block.match(/<media:(?:content|thumbnail)[^>]*url=["']([^"']+)["'][^>]*\/?>/i);
  if (media) {
    const u = resolveSafeImageUrl(media[1], baseUrl);
    if (u) return u;
  }
  // 2. enclosure with image type
  const enc1 = block.match(/<enclosure[^>]*type=["']image\/[^"']+["'][^>]*url=["']([^"']+)["'][^>]*\/?>/i);
  if (enc1) {
    const u = resolveSafeImageUrl(enc1[1], baseUrl);
    if (u) return u;
  }
  const enc2 = block.match(/<enclosure[^>]*url=["']([^"']+)["'][^>]*type=["']image\/[^"']+["'][^>]*\/?>/i);
  if (enc2) {
    const u = resolveSafeImageUrl(enc2[1], baseUrl);
    if (u) return u;
  }
  // 3. First <img> tag inside decoded description/content
  const decoded = decodeEntities(block);
  const img = decoded.match(/<img[^>]*src=["']([^"']+)["'][^>]*>/i);
  if (img) {
    const u = resolveSafeImageUrl(img[1], baseUrl);
    if (u) return u;
  }
  return null;
}

function extractMetaImage(html, baseUrl) {
  if (!html) return null;
  const patterns = [
    /<meta[^>]*property=["']og:image(?::secure_url)?["'][^>]*content=["']([^"']+)["'][^>]*>/i,
    /<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image(?::secure_url)?["'][^>]*>/i,
    /<meta[^>]*name=["']twitter:image(?::src)?["'][^>]*content=["']([^"']+)["'][^>]*>/i,
    /<meta[^>]*content=["']([^"']+)["'][^>]*name=["']twitter:image(?::src)?["'][^>]*>/i,
    /<meta[^>]*name=["']og:image["'][^>]*content=["']([^"']+)["'][^>]*>/i
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) {
      const u = resolveSafeImageUrl(m[1], baseUrl);
      if (u) return u;
    }
  }
  return null;
}

function parseRSS(xml, sourceName, sourceKey) {
  const items = [];
  const matches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const m of matches) {
    const block = m[1];
    const title = stripHtml(extractTag(block, 'title'));
    const url = stripHtml(extractTag(block, 'link')) || stripHtml(extractTag(block, 'guid'));
    const pubRaw = extractTag(block, 'pubDate') || extractTag(block, 'dc:date');
    const desc =
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'description') ||
      '';
    const snippet = stripHtml(desc).slice(0, 700);
    const imageUrl = extractFeedImage(block, url) || extractFeedImage(desc, url);
    const publishedAt = pubRaw && !Number.isNaN(Date.parse(pubRaw))
      ? new Date(pubRaw).toISOString()
      : new Date().toISOString();
    if (!title || !url || !/^https?:\/\//i.test(url)) continue;
    items.push({
      id: makeArticleId(url, title),
      title,
      url,
      source: sourceName,
      sourceKey,
      publishedAt,
      snippet,
      imageUrl,
      points: null,
      comments: null
    });
  }
  return items;
}

function parseAtom(xml, sourceName, sourceKey) {
  const items = [];
  const matches = xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi);
  for (const m of matches) {
    const block = m[1];
    const title = stripHtml(extractTag(block, 'title'));
    const url = extractAtomLink(block);
    const pubRaw = extractTag(block, 'published') || extractTag(block, 'updated');
    const body = extractTag(block, 'content') || extractTag(block, 'summary') || '';
    const snippet = stripHtml(body).slice(0, 700);
    const imageUrl = extractFeedImage(block, url) || extractFeedImage(body, url);
    const publishedAt = pubRaw && !Number.isNaN(Date.parse(pubRaw))
      ? new Date(pubRaw).toISOString()
      : new Date().toISOString();
    if (!title || !url || !/^https?:\/\//i.test(url)) continue;
    items.push({
      id: makeArticleId(url, title),
      title,
      url,
      source: sourceName,
      sourceKey,
      publishedAt,
      snippet,
      imageUrl,
      points: null,
      comments: null
    });
  }
  return items;
}

function parseHN(jsonText, sourceName, sourceKey) {
  const data = JSON.parse(jsonText);
  const hits = Array.isArray(data.hits) ? data.hits : [];
  return hits
    .map((h) => {
      const title = (h.title || '').trim();
      const url = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
      if (!title || !url) return null;
      const snippet = stripHtml(h.story_text || '').slice(0, 500) ||
        `Hacker News front page discussion (${h.points || 0} points, ${h.num_comments || 0} comments).`;
      return {
        id: makeArticleId(url, title),
        title,
        url,
        source: sourceName,
        sourceKey,
        hnUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
        publishedAt: h.created_at || new Date().toISOString(),
        snippet,
        points: h.points || 0,
        comments: h.num_comments || 0
      };
    })
    .filter(Boolean);
}

async function fetchSingleFeed(feed) {
  const raw = await fetchWithTimeout(feed.url, 12000);
  if (feed.type === 'hn') return parseHN(raw, feed.name, feed.key);
  if (feed.type === 'rss') return parseRSS(raw, feed.name, feed.key);
  return parseAtom(raw, feed.name, feed.key);
}

function titleFingerprint(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

/**
 * Selects a balanced mix of top 15 articles across all 5 sources,
 * prioritizing recency and HN points.
 */
function selectBalancedArticles(bySource, limit = 15) {
  const now = Date.now();
  const scoreItem = (item) => {
    const ageHours = Math.max(0, (now - Date.parse(item.publishedAt || 0)) / 3600000);
    const recencyScore = Math.max(0, 100 - ageHours * 1.4);
    const hnBoost = item.points ? Math.min(45, Math.log10(item.points + 1) * 18) : 0;
    return recencyScore + hnBoost;
  };

  for (const list of Object.values(bySource)) {
    list.sort((a, b) => scoreItem(b) - scoreItem(a));
  }

  const seenUrls = new Set();
  const seenTitles = new Set();
  const selected = [];
  const cursors = {};
  const keys = Object.keys(bySource);
  keys.forEach((k) => { cursors[k] = 0; });

  // Round-robin balanced selection so every feed contributes
  const maxRounds = limit;
  for (let round = 0; round < maxRounds && selected.length < limit; round++) {
    let addedInRound = false;
    for (const k of keys) {
      if (selected.length >= limit) break;
      const list = bySource[k];
      while (cursors[k] < list.length) {
        const candidate = list[cursors[k]++];
        const nUrl = normalizeUrl(candidate.url);
        const tFp = titleFingerprint(candidate.title);
        if (seenUrls.has(nUrl) || seenTitles.has(tFp)) continue;
        seenUrls.add(nUrl);
        seenTitles.add(tFp);
        selected.push(candidate);
        addedInRound = true;
        break;
      }
    }
    if (!addedInRound) break;
  }

  return selected;
}

async function scrapeArticleBody(article) {
  // Skip binary/non-HTML URLs
  if (/\.(pdf|png|jpe?g|gif|zip|mp4|mp3)(\?|$)/i.test(article.url)) {
    return { text: article.snippet || '', scraped: false, imageUrl: article.imageUrl || null };
  }
  try {
    const html = await fetchWithTimeout(article.url, 6000, {}, MAX_ARTICLE_HTML_BYTES);
    if (!html || typeof html !== 'string') {
      return { text: article.snippet || '', scraped: false, imageUrl: article.imageUrl || null };
    }

    const metaImg = extractMetaImage(html, article.url);
    const imageUrl = metaImg || article.imageUrl || null;

    // Prefer <article> or <main> content block if present
    const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    const target = articleMatch ? articleMatch[1] : (mainMatch ? mainMatch[1] : html);

    // Try extracting meaningful paragraph text first
    const paragraphs = [];
    for (const pm of target.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const cleaned = stripHtml(pm[1]);
      if (cleaned.length >= 45 && !/cookie|subscribe|sign up|privacy policy|terms of service/i.test(cleaned)) {
        paragraphs.push(cleaned);
      }
    }
    const joined = paragraphs.join(' ').trim();
    const text = (joined.length >= 220 ? joined : stripHtml(target)).slice(0, 1500);

    if (text.length >= 160) {
      return { text, scraped: true, imageUrl };
    }
    return { text: article.snippet || text, scraped: false, imageUrl };
  } catch {
    return { text: article.snippet || '', scraped: false, imageUrl: article.imageUrl || null };
  }
}

async function fetchNews(options = {}, onProgress = () => {}) {
  const limit = options.limit || 15;
  const skipScrapeIds = options.skipScrapeIds instanceof Set
    ? options.skipScrapeIds
    : new Set(Array.isArray(options.skipScrapeIds) ? options.skipScrapeIds : []);
  onProgress({ phase: 'news', message: 'Fetching 5 live tech & AI news feeds...' });

  const errors = [];
  const bySource = {};

  const settled = await Promise.allSettled(FEEDS.map((f) => fetchSingleFeed(f)));
  settled.forEach((res, idx) => {
    const feed = FEEDS[idx];
    if (res.status === 'fulfilled') {
      bySource[feed.key] = res.value;
    } else {
      errors.push(`${feed.name}: ${res.reason?.message}`);
      bySource[feed.key] = [];
    }
  });

  const selected = selectBalancedArticles(bySource, limit);
  const feedCounts = {};
  for (const [k, v] of Object.entries(bySource)) feedCounts[k] = v.length;

  // Skip re-scraping articles that are already summarized by local agy.exe
  const enriched = [];
  const needsScrape = [];
  for (const a of selected) {
    if (skipScrapeIds.has(a.id)) {
      enriched.push({
        ...a,
        bodyText: a.snippet || '',
        bodyScraped: false,
        skippedScrape: true
      });
    } else {
      needsScrape.push(a);
    }
  }

  // Scrape bodies in parallel batches of 5 to be fast and polite
  const batchSize = 5;
  for (let i = 0; i < needsScrape.length; i += batchSize) {
    const chunk = needsScrape.slice(i, i + batchSize);
    onProgress({
      phase: 'scraping',
      message: `Scraping articles ${Math.min(i + chunk.length, needsScrape.length)}/${needsScrape.length}...`,
      current: Math.min(i + chunk.length, needsScrape.length),
      total: needsScrape.length
    });
    const scraped = await Promise.all(chunk.map((a) => scrapeArticleBody(a)));
    chunk.forEach((a, idx) => {
      enriched.push({
        ...a,
        imageUrl: scraped[idx].imageUrl || a.imageUrl || null,
        bodyText: scraped[idx].text,
        bodyScraped: scraped[idx].scraped
      });
    });
  }

  return {
    articles: enriched,
    feedCounts,
    errors
  };
}

module.exports = {
  FEEDS,
  fetchNews,
  scrapeArticleBody,
  extractMetaImage,
  stripHtml
};
