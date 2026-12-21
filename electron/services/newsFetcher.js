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

async function fetchWithTimeout(url, timeoutMs = 12000, extraHeaders = {}) {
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
    return await res.text();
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
    return { text: article.snippet || '', scraped: false };
  }
  try {
    const html = await fetchWithTimeout(article.url, 6000);
    if (!html || typeof html !== 'string') {
      return { text: article.snippet || '', scraped: false };
    }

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
      return { text, scraped: true };
    }
    return { text: article.snippet || text, scraped: false };
  } catch {
    return { text: article.snippet || '', scraped: false };
  }
}

async function fetchNews(options = {}, onProgress = () => {}) {
  const limit = options.limit || 15;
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

  // Scrape bodies in parallel batches of 5 to be fast and polite
  const enriched = [];
  const batchSize = 5;
  for (let i = 0; i < selected.length; i += batchSize) {
    const chunk = selected.slice(i, i + batchSize);
    onProgress({
      phase: 'scraping',
      message: `Scraping articles ${Math.min(i + chunk.length, selected.length)}/${selected.length}...`,
      current: Math.min(i + chunk.length, selected.length),
      total: selected.length
    });
    const scraped = await Promise.all(chunk.map((a) => scrapeArticleBody(a)));
    chunk.forEach((a, idx) => {
      enriched.push({
        ...a,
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
  stripHtml
};
