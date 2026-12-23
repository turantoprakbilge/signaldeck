/**
 * Zero-API-Key Media Catalog:
 *  - YouTube Music live search (Innertube WEB_REMIX)
 *  - YouTube live video search (ytInitialData)
 *  - YouTube channel RSS feeds (AI/Tech + Focus Music)
 *  - Spotify & YouTube URL/URI parser + official oEmbed resolver
 */

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const YTM_FILTER_PARAMS = {
  songs: 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D',
  videos: 'EgWKAQIQAWoKEAMQBBAJEAoQBQ%3D%3D',
  albums: 'EgWKAQIYAWoKEAMQBBAJEAoQBQ%3D%3D',
  playlists: 'EgWKAQIoAWoKEAMQBBAJEAoQBQ%3D%3D'
};

const DEFAULT_SPOTIFY_PRESETS = [
  {
    id: '37i9dQZF1DX5trt9i14X7j',
    type: 'playlist',
    title: 'Coding Mode',
    subtitle: 'Spotify Editorial',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DX5trt9i14X7j',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX5trt9i14X7j?utm_source=generator&theme=0',
    builtin: true
  },
  {
    id: '37i9dQZF1DWZeKCadgRdKQ',
    type: 'playlist',
    title: 'Deep Focus',
    subtitle: 'Ambient & Post-Rock',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0',
    builtin: true
  },
  {
    id: '37i9dQZF1DWWQRwui0ExPn',
    type: 'playlist',
    title: 'lofi beats',
    subtitle: 'Chill Beats',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0',
    builtin: true
  },
  {
    id: '37i9dQZF1DX8NTLI2TtZa6',
    type: 'playlist',
    title: 'Intense Studying',
    subtitle: 'Classical Focus',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DX8NTLI2TtZa6',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX8NTLI2TtZa6?utm_source=generator&theme=0',
    builtin: true
  },
  {
    id: '37i9dQZF1DX0SM0LYsmbMT',
    type: 'playlist',
    title: 'Jazz Vibes',
    subtitle: 'Late-Night Instrumentals',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DX0SM0LYsmbMT',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX0SM0LYsmbMT?utm_source=generator&theme=0',
    builtin: true
  },
  {
    id: '37i9dQZF1DX4sWSpwq3LiO',
    type: 'playlist',
    title: 'Peaceful Piano',
    subtitle: 'Soft Keys',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0',
    builtin: true
  }
];

const DEFAULT_YTM_STATIONS = [
  {
    videoId: 'rFZHOHl-L8A',
    title: 'lofi hip hop radio — beats to relax/study',
    artist: 'Lofi Girl',
    duration: 'LIVE',
    isLive: true,
    thumbnail: 'https://i.ytimg.com/vi/rFZHOHl-L8A/mqdefault.jpg',
    url: 'https://music.youtube.com/watch?v=rFZHOHl-L8A',
    builtin: true
  },
  {
    videoId: '4xDzrJKXOOY',
    title: 'synthwave radio — beats to chill/game',
    artist: 'Lofi Girl',
    duration: 'LIVE',
    isLive: true,
    thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/mqdefault.jpg',
    url: 'https://music.youtube.com/watch?v=4xDzrJKXOOY',
    builtin: true
  },
  {
    videoId: 'lTRiuFIWV54',
    title: '1 A.M Study Session [lofi hip hop]',
    artist: 'Lofi Girl',
    duration: '1:01:14',
    isLive: false,
    thumbnail: 'https://i.ytimg.com/vi/lTRiuFIWV54/mqdefault.jpg',
    url: 'https://music.youtube.com/watch?v=lTRiuFIWV54',
    builtin: true
  },
  {
    videoId: 'fXurOgqIINI',
    title: 'Deep Work Music — Block Distractions',
    artist: 'Work Zone Music',
    duration: 'MIX',
    isLive: false,
    thumbnail: 'https://i.ytimg.com/vi/fXurOgqIINI/mqdefault.jpg',
    url: 'https://music.youtube.com/watch?v=fXurOgqIINI',
    builtin: true
  }
];

const DEFAULT_YOUTUBE_CHANNELS = [
  { id: 'UCsBjURrPoezykLs9EqgamOA', name: 'Fireship', category: 'AI / TECH', builtin: true },
  { id: 'UCbfYPyITQ-7l4upoX8nvctg', name: 'Two Minute Papers', category: 'AI / TECH', builtin: true },
  { id: 'UCNJ1Ymd5yFuUPtn21xtRbbw', name: 'AI Explained', category: 'AI / TECH', builtin: true },
  { id: 'UCawZsQWqfGSbCI5yjkdVkTA', name: 'Matthew Berman', category: 'AI / TECH', builtin: true },
  { id: 'UCYO_jab_esuFRV4b17AJtAw', name: '3Blue1Brown', category: 'AI / TECH', builtin: true },
  { id: 'UCXUPKJO5MZQN11PqgIvyuvQ', name: 'Andrej Karpathy', category: 'AI / TECH', builtin: true },
  { id: 'UC9-y-6csu5WGm29I7JiwpnA', name: 'Computerphile', category: 'AI / TECH', builtin: true },
  { id: 'UCSJ4gkVC6NrvII8umztf0Ow', name: 'Lofi Girl', category: 'MUSIC', builtin: true }
];

async function fetchWithTimeout(url, opts = {}, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function decodeXml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function parseSpotifyInput(raw) {
  const input = String(raw || '').trim();
  if (!input) return null;

  // spotify:playlist:37i9d...
  const uriMatch = input.match(/^spotify:(track|album|playlist|episode|show|artist):([A-Za-z0-9]{10,32})$/i);
  if (uriMatch) {
    const type = uriMatch[1].toLowerCase();
    const id = uriMatch[2];
    return {
      type,
      id,
      url: `https://open.spotify.com/${type}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`
    };
  }

  // https://open.spotify.com/intl-tr/playlist/37i9d...?si=...
  const urlMatch = input.match(
    /open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{10,32})/i
  );
  if (urlMatch) {
    const type = urlMatch[1].toLowerCase();
    const id = urlMatch[2];
    return {
      type,
      id,
      url: `https://open.spotify.com/${type}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`
    };
  }

  return null;
}

async function resolveSpotifyInput(raw) {
  const parsed = parseSpotifyInput(raw);
  if (!parsed) {
    return { ok: false, error: 'Paste a valid Spotify track, album, playlist, episode, or artist link.' };
  }
  let title = `${parsed.type.toUpperCase()} · ${parsed.id.slice(0, 6)}`;
  let thumbnail = null;
  try {
    const r = await fetchWithTimeout(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.url)}`,
      { headers: { 'User-Agent': UA } },
      7000
    );
    if (r.ok) {
      const j = await r.json();
      if (j.title) title = String(j.title).trim();
      if (j.thumbnail_url) thumbnail = j.thumbnail_url;
    }
  } catch {
    // fallback to parsed ID/type
  }
  return {
    ok: true,
    item: {
      ...parsed,
      title,
      subtitle: parsed.type.charAt(0).toUpperCase() + parsed.type.slice(1),
      thumbnail,
      builtin: false
    }
  };
}

function parseYouTubeInput(raw) {
  const input = String(raw || '').trim();
  if (!input) return null;

  // Bare 11-char videoId
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return { kind: 'video', videoId: input, url: `https://www.youtube.com/watch?v=${input}` };
  }

  try {
    const u = new URL(input.startsWith('http') ? input : `https://${input}`);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    const listId = u.searchParams.get('list');
    if (host === 'youtu.be') {
      const vid = u.pathname.slice(1).split('/')[0];
      if (/^[A-Za-z0-9_-]{11}$/.test(vid)) {
        return {
          kind: 'video',
          videoId: vid,
          listId: listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId) ? listId : null,
          url: `https://www.youtube.com/watch?v=${vid}`
        };
      }
    }
    if (host.endsWith('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) {
        return {
          kind: 'video',
          videoId: v,
          listId: listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId) ? listId : null,
          url: u.toString()
        };
      }
      const pathMatch = u.pathname.match(/^\/(?:live|shorts|embed)\/([A-Za-z0-9_-]{11})/);
      if (pathMatch) {
        return {
          kind: 'video',
          videoId: pathMatch[1],
          listId: null,
          url: `https://www.youtube.com/watch?v=${pathMatch[1]}`
        };
      }
      if (listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId)) {
        return {
          kind: 'playlist',
          listId,
          url: `https://www.youtube.com/playlist?list=${listId}`
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function resolveYouTubeInput(raw) {
  const parsed = parseYouTubeInput(raw);
  if (!parsed) {
    return { ok: false, error: 'Paste a valid YouTube or YouTube Music video/playlist URL.' };
  }
  let title = parsed.kind === 'playlist' ? `Playlist ${parsed.listId.slice(0, 8)}` : parsed.videoId;
  let author = 'YouTube';
  let thumbnail = parsed.videoId ? `https://i.ytimg.com/vi/${parsed.videoId}/mqdefault.jpg` : null;
  try {
    const r = await fetchWithTimeout(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(parsed.url)}`,
      { headers: { 'User-Agent': UA } },
      7000
    );
    if (r.ok) {
      const j = await r.json();
      if (j.title) title = String(j.title).trim();
      if (j.author_name) author = String(j.author_name).trim();
      if (j.thumbnail_url) thumbnail = j.thumbnail_url;
    }
  } catch {
    // ignore oembed failure
  }
  return {
    ok: true,
    item: {
      ...parsed,
      title,
      channel: author,
      artist: author,
      thumbnail,
      source: String(raw || '').includes('music.youtube.com') ? 'ytmusic' : 'youtube'
    }
  };
}

async function searchYouTubeMusic(query, filter = 'songs') {
  const q = String(query || '').trim();
  if (!q) return { ok: true, items: [] };

  const body = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: '1.20250101.01.00',
        hl: 'en',
        gl: 'US'
      }
    },
    query: q
  };
  const param = YTM_FILTER_PARAMS[filter];
  if (param) body.params = decodeURIComponent(param);

  try {
    const r = await fetchWithTimeout(
      'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': UA,
          Origin: 'https://music.youtube.com'
        },
        body: JSON.stringify(body)
      },
      9000
    );
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const sections =
      j?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer
        ?.contents || [];
    const items = [];
    const seen = new Set();

    for (const s of sections) {
      for (const c of s?.musicShelfRenderer?.contents || []) {
        const m = c?.musicResponsiveListItemRenderer;
        if (!m) continue;
        const vid =
          m?.playlistItemData?.videoId ||
          m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
            ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
          m?.navigationEndpoint?.watchEndpoint?.videoId;
        const browseId =
          m?.navigationEndpoint?.browseEndpoint?.browseId ||
          m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
            ?.playNavigationEndpoint?.watchPlaylistEndpoint?.playlistId;
        const playlistId =
          m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
            ?.playNavigationEndpoint?.watchPlaylistEndpoint?.playlistId ||
          (String(browseId || '').startsWith('VL') ? String(browseId).slice(2) : null);

        const title = m?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
        const subRuns = m?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
        const subText = subRuns.map((x) => x.text).join('').trim();
        const subParts = subText.split(' • ').map((p) => p.trim()).filter(Boolean);
        const artist = subParts[0] || '';
        const durCandidate = subParts[subParts.length - 1] || '';
        const duration = /^\d{1,2}:\d{2}(:\d{2})?$/.test(durCandidate) ? durCandidate : '';
        const album = subParts.length >= 3 ? subParts[1] : '';
        const thumbs = m?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        const thumbnail =
          thumbs[thumbs.length - 1]?.url ||
          (vid ? `https://i.ytimg.com/vi/${vid}/mqdefault.jpg` : null);

        if (!title) continue;
        if (filter === 'playlists' || filter === 'albums') {
          const listId = playlistId || null;
          if (!listId && !vid) continue;
          const key = listId || vid;
          if (seen.has(key)) continue;
          seen.add(key);
          items.push({
            id: key,
            kind: listId ? 'playlist' : 'video',
            videoId: vid || null,
            listId,
            title,
            artist: subText || 'YouTube Music',
            album,
            duration,
            thumbnail,
            source: 'ytmusic',
            url: listId
              ? `https://music.youtube.com/playlist?list=${listId}`
              : `https://music.youtube.com/watch?v=${vid}`
          });
        } else {
          if (!vid || seen.has(vid)) continue;
          seen.add(vid);
          items.push({
            id: vid,
            kind: 'video',
            videoId: vid,
            title,
            artist: artist || subText || 'YouTube Music',
            album,
            duration,
            thumbnail,
            source: 'ytmusic',
            url: `https://music.youtube.com/watch?v=${vid}`
          });
        }
        if (items.length >= 16) break;
      }
      if (items.length >= 16) break;
    }

    return { ok: true, items };
  } catch (err) {
    // Graceful fallback to standard YouTube search
    const fallback = await searchYouTube(`${q} official audio`);
    return {
      ok: fallback.ok,
      items: (fallback.items || []).map((it) => ({ ...it, artist: it.channel, source: 'ytmusic' })),
      error: fallback.ok ? null : err.message
    };
  }
}

async function searchYouTube(query) {
  const q = String(query || '').trim();
  if (!q) return { ok: true, items: [] };
  try {
    const r = await fetchWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' } },
      9000
    );
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const html = await r.text();
    const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
    if (!m) throw new Error('Could not parse YouTube results');
    const data = JSON.parse(m[1]);
    const secs =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const items = [];
    const seen = new Set();

    for (const s of secs) {
      for (const entry of s?.itemSectionRenderer?.contents || []) {
        const vr = entry?.videoRenderer;
        if (!vr?.videoId || seen.has(vr.videoId)) continue;
        seen.add(vr.videoId);
        const title = vr.title?.runs?.map((x) => x.text).join('') || '';
        const channel = vr.ownerText?.runs?.[0]?.text || 'YouTube';
        const duration = vr.lengthText?.simpleText || '';
        const isLive =
          !duration &&
          Boolean(
            vr.badges?.some((b) =>
              String(b?.metadataBadgeRenderer?.label || '').toLowerCase().includes('live')
            ) || vr.thumbnailOverlays?.some((o) => o?.thumbnailOverlayTimeStatusRenderer?.style === 'LIVE')
          );
        const publishedText = vr.publishedTimeText?.simpleText || '';
        const viewsText = vr.shortViewCountText?.simpleText || vr.viewCountText?.simpleText || '';
        const thumbs = vr.thumbnail?.thumbnails || [];
        const thumbnail =
          thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vr.videoId}/mqdefault.jpg`;
        items.push({
          id: vr.videoId,
          kind: 'video',
          videoId: vr.videoId,
          title,
          channel,
          duration: isLive ? 'LIVE' : duration,
          isLive,
          publishedText,
          viewsText,
          thumbnail,
          source: 'youtube',
          url: `https://www.youtube.com/watch?v=${vr.videoId}`
        });
        if (items.length >= 16) break;
      }
      if (items.length >= 16) break;
    }

    return { ok: true, items };
  } catch (err) {
    return { ok: false, items: [], error: err.message };
  }
}

const RSS_CONCURRENCY = 5;
const rssCache = new Map();

async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= items.length) break;
        results[idx] = await fn(items[idx], idx);
      }
    })
  );
  return results;
}

async function fetchChannelRss(channel) {
  const cached = rssCache.get(channel.id);
  const headers = { 'User-Agent': UA };
  if (cached?.etag) headers['If-None-Match'] = cached.etag;
  if (cached?.lastModified) headers['If-Modified-Since'] = cached.lastModified;

  try {
    const r = await fetchWithTimeout(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel.id)}`,
      { headers },
      8000
    );
    if (r.status === 304 && cached?.videos) {
      return cached.videos;
    }
    if (!r.ok) return cached?.videos || [];
    const xml = await r.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
    const out = [];
    for (const block of entries.slice(0, 6)) {
      const videoId = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
      const title = decodeXml(block.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim());
      const publishedAt = block.match(/<published>([^<]+)<\/published>/)?.[1]?.trim();
      const author = decodeXml(block.match(/<author>\s*<name>([\s\S]*?)<\/name>/)?.[1]?.trim());
      const viewsRaw = block.match(/views="(\d+)"/)?.[1];
      const thumb =
        block.match(/<media:thumbnail url="([^"]+)"/)?.[1] ||
        (videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : null);
      if (!videoId || !title) continue;
      out.push({
        id: videoId,
        videoId,
        title,
        channelId: channel.id,
        channel: author || channel.name,
        category: channel.category || 'AI / TECH',
        publishedAt: publishedAt || null,
        views: viewsRaw ? Number(viewsRaw) : null,
        thumbnail: thumb,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        source: 'youtube'
      });
    }
    rssCache.set(channel.id, {
      etag: r.headers.get('etag') || null,
      lastModified: r.headers.get('last-modified') || null,
      videos: out
    });
    return out;
  } catch {
    return cached?.videos || [];
  }
}

async function fetchYouTubeChannelFeeds(channels = DEFAULT_YOUTUBE_CHANNELS) {
  const list = Array.isArray(channels) && channels.length > 0 ? channels : DEFAULT_YOUTUBE_CHANNELS;
  const results = await mapWithConcurrency(list, RSS_CONCURRENCY, (c) => fetchChannelRss(c));
  const flat = results.flat();
  const seen = new Set();
  const deduped = [];
  for (const v of flat) {
    if (seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    deduped.push(v);
  }
  deduped.sort((a, b) => Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0));
  return {
    videos: deduped.slice(0, 80),
    fetchedAt: new Date().toISOString()
  };
}

async function resolveYouTubeChannelId(raw, category = 'AI / TECH') {
  const input = String(raw || '').trim();
  if (!input) return { ok: false, error: 'Enter a YouTube @handle, channel URL, or UC... ID.' };

  if (/^UC[\w-]{22}$/.test(input)) {
    const sample = await fetchChannelRss({ id: input, name: input, category });
    const name = sample[0]?.channel || input;
    return { ok: true, channel: { id: input, name, category, builtin: false } };
  }

  let targetUrl = input;
  if (/^@[\w.-]+$/.test(input)) {
    targetUrl = `https://www.youtube.com/${input}`;
  } else if (!/^https?:\/\//i.test(input)) {
    targetUrl = `https://www.youtube.com/@${input.replace(/^\/+/, '')}`;
  }

  try {
    const u = new URL(targetUrl);
    if (!u.hostname.endsWith('youtube.com')) {
      return { ok: false, error: 'Only youtube.com channel URLs or @handles are supported.' };
    }
    const r = await fetchWithTimeout(u.toString(), { headers: { 'User-Agent': UA } }, 9000);
    if (!r.ok) return { ok: false, error: `YouTube returned HTTP ${r.status}` };
    const html = await r.text();
    const cid =
      html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] ||
      html.match(/channel_id=(UC[\w-]{22})/)?.[1];
    if (!cid) return { ok: false, error: 'Could not find channel ID on that page.' };
    const ogTitle = decodeXml(
      html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ||
        html.match(/<title>([^<]+)<\/title>/)?.[1] ||
        cid
    ).replace(/\s*-\s*YouTube$/i, '');
    return {
      ok: true,
      channel: { id: cid, name: ogTitle.trim() || cid, category, builtin: false }
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function fetchYouTubePlaylist(raw) {
  const input = String(raw || '').trim();
  if (!input) return { ok: false, error: 'Paste a YouTube or YouTube Music playlist link or list ID.' };

  let listId = null;
  if (/^(PL|OLAK5uy_|RD|UU|FL|LL)[A-Za-z0-9_-]{8,64}$/.test(input)) {
    listId = input;
  } else {
    const parsed = parseYouTubeInput(input);
    if (parsed?.listId) listId = parsed.listId;
  }
  if (!listId) {
    return { ok: false, error: 'Could not find a playlist ID (?list=...) in that link.' };
  }

  try {
    const r = await fetchWithTimeout(
      'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': UA,
          Origin: 'https://music.youtube.com'
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB_REMIX',
              clientVersion: '1.20250101.01.00',
              hl: 'en',
              gl: 'US'
            }
          },
          browseId: listId.startsWith('VL') ? listId : `VL${listId}`
        })
      },
      10000
    );
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const header =
      j?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer
        ?.contents?.[0]?.musicResponsiveHeaderRenderer ||
      j?.header?.musicDetailHeaderRenderer ||
      j?.header?.musicResponsiveHeaderRenderer ||
      null;
    const title =
      header?.title?.runs?.map((x) => x.text).join('').trim() ||
      `Playlist ${listId.slice(0, 8)}`;
    const subtitle =
      header?.subtitle?.runs?.map((x) => x.text).join('').trim() || 'YouTube Music Playlist';
    const headerThumbs =
      header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
      header?.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails ||
      [];
    const thumbnail = headerThumbs[headerThumbs.length - 1]?.url || null;

    const shelfItems =
      j?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents?.sectionListRenderer
        ?.contents?.[0]?.musicPlaylistShelfRenderer?.contents ||
      j?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
        ?.sectionListRenderer?.contents?.[0]?.musicPlaylistShelfRenderer?.contents ||
      [];

    const tracks = [];
    for (const entry of shelfItems.slice(0, 100)) {
      const m = entry?.musicResponsiveListItemRenderer;
      if (!m) continue;
      const vid =
        m?.playlistItemData?.videoId ||
        m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
          ?.playNavigationEndpoint?.watchEndpoint?.videoId;
      if (!vid) continue;
      const tTitle =
        m?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || vid;
      const artist =
        m?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text ||
        'YouTube Music';
      const dur =
        m?.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || '';
      const tThumbs = m?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
      tracks.push({
        videoId: vid,
        title: tTitle,
        artist,
        duration: /^\d{1,2}:\d{2}(:\d{2})?$/.test(dur) ? dur : '',
        thumbnail: tThumbs[tThumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
        url: `https://music.youtube.com/watch?v=${vid}&list=${listId}`
      });
    }

    if (tracks.length === 0) {
      return {
        ok: false,
        error: 'Playlist appears private or empty. Set it to Unlisted/Public to import without OAuth, or connect Google below.'
      };
    }

    return {
      ok: true,
      playlist: {
        id: listId,
        listId,
        title,
        subtitle,
        thumbnail: thumbnail || tracks[0]?.thumbnail || null,
        itemCount: tracks.length,
        url: `https://music.youtube.com/playlist?list=${listId}`,
        source: 'imported',
        tracks
      }
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  DEFAULT_SPOTIFY_PRESETS,
  DEFAULT_YTM_STATIONS,
  DEFAULT_YOUTUBE_CHANNELS,
  parseSpotifyInput,
  resolveSpotifyInput,
  parseYouTubeInput,
  resolveYouTubeInput,
  searchYouTubeMusic,
  searchYouTube,
  fetchYouTubePlaylist,
  fetchYouTubeChannelFeeds,
  resolveYouTubeChannelId
};
