/**
 * Shared helpers for SignalDeck media panels.
 */

export function ytmExec(wv, code) {
  if (!wv) return;
  try {
    if (typeof wv.executeJavaScript === 'function') {
      wv.executeJavaScript(code).catch(() => {});
    }
  } catch {}
}

export function extractVideoAndList(rawUrl) {
  const s = String(rawUrl || '');
  const v = s.match(/[?&]v=([A-Za-z0-9_-]{11})/) || s.match(/\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})/) || s.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
  const l = s.match(/[?&]list=([A-Za-z0-9_-]{10,64})/);
  return {
    videoId: v ? v[1] : null,
    listId: l ? l[1] : null
  };
}

export const WEBVIEW_DARK_SCROLLBAR_CSS = `
  ::-webkit-scrollbar { width: 6px !important; height: 5px !important; }
  ::-webkit-scrollbar-track { background: transparent !important; }
  ::-webkit-scrollbar-thumb { background: rgba(244,241,234,0.22) !important; border-radius: 3px !important; }
  ::-webkit-scrollbar-thumb:hover { background: rgba(255,77,28,0.68) !important; }
`;

export const YTM_PROBE_JS = `(() => {
  try {
    const v = document.querySelector('video');
    const bar = document.querySelector('ytmusic-player-bar');
    const isAd = Boolean(document.querySelector('.ad-showing, .ytp-ad-player-overlay, ytmusic-player-bar[is-advertisement]'));
    const tRaw = bar?.querySelector('.title')?.textContent?.trim() || '';
    const fallbackT = (document.title || '').replace(/\\s*-\\s*YouTube Music\\s*$/i, '').trim();
    const t = tRaw || (fallbackT && fallbackT.toLowerCase() !== 'youtube music' ? fallbackT : '');
    const byRaw = bar?.querySelector('.byline')?.textContent?.trim()?.replace(/\\s+/g, ' ') || '';
    const by = isAd ? 'Ad playing…' : (/video will play after ad/i.test(byRaw) ? '' : byRaw);
    const img = bar?.querySelector('img.image')?.getAttribute('src') || '';
    const playBtn = document.querySelector('#play-pause-button button') || document.querySelector('#play-pause-button');
    const lbl = (playBtn?.getAttribute('aria-label') || playBtn?.getAttribute('title') || '').toLowerCase();
    const playing = v ? (!v.paused && !v.ended && v.readyState >= 2) : Boolean(t && lbl.includes('pause'));
    const ct = v && Number.isFinite(v.currentTime) ? v.currentTime : 0;
    const dur = v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    const hasSignIn = Boolean(document.querySelector('ytmusic-nav-bar a.sign-in-link, a.sign-in-link, ytmusic-guide-signin-promo-renderer, a[href*="accounts.google.com/ServiceLogin"]'));
    const hasAvatar = Boolean(document.querySelector('ytmusic-settings-button img#img, ytmusic-nav-bar button#avatar-btn img'));
    const signedIn = hasAvatar ? true : hasSignIn ? false : null;
    return { t, by, img, playing, ct, dur, isAd, signedIn, canSeek: Boolean(v && dur > 0 && !isAd) };
  } catch (e) { return null; }
})()`;

export const YT_PROBE_JS = `(() => {
  try {
    const v = document.querySelector('video');
    const isAd = Boolean(document.querySelector('.ad-showing, .ytp-ad-player-overlay'));
    const url = location.href;
    const vm = url.match(/[?&]v=([A-Za-z0-9_-]{11})/) || url.match(/\\/(?:shorts|live)\\/([A-Za-z0-9_-]{11})/);
    const vid = vm ? vm[1] : '';
    const isWatch = Boolean(vid);
    const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, h1.title yt-formatted-string, #title h1 yt-formatted-string');
    const rawTitle = (titleEl?.textContent || document.title || '').replace(/\\s*-\\s*YouTube\\s*$/i, '').replace(/^\\(\\d+\\)\\s*/, '').trim();
    const t = isWatch && rawTitle && rawTitle.toLowerCase() !== 'youtube' ? rawTitle : '';
    const chEl = document.querySelector('#owner #channel-name a, ytd-video-owner-renderer #channel-name a, ytd-channel-name a');
    const by = isAd ? 'Ad playing…' : (chEl?.textContent?.trim() || '');
    const img = vid ? 'https://i.ytimg.com/vi/' + vid + '/mqdefault.jpg' : '';
    const playing = v ? (!v.paused && !v.ended && v.readyState >= 2) : false;
    const ct = v && Number.isFinite(v.currentTime) ? v.currentTime : 0;
    const dur = v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    return { t, by, img, playing, ct, dur, isAd, isWatch, canSeek: Boolean(v && dur > 0 && !isAd) };
  } catch (e) { return null; }
})()`;

export function buildDeckActionJs(deck, action, value) {
  if (deck === 'ytmusic') {
    if (action === 'playPause') {
      return `(() => {
        const b = document.querySelector('#play-pause-button button') || document.querySelector('#play-pause-button');
        if (b) { b.click(); return true; }
        const v = document.querySelector('video');
        if (v) { v.paused ? v.play().catch(()=>{}) : v.pause(); return true; }
        return false;
      })()`;
    }
    if (action === 'play') {
      return `(() => {
        const v = document.querySelector('video');
        if (v && !v.paused) return true;
        const b = document.querySelector('#play-pause-button button') || document.querySelector('#play-pause-button');
        if (b) { b.click(); return true; }
        if (v) { v.play().catch(()=>{}); return true; }
        return false;
      })()`;
    }
    if (action === 'pause') {
      return `(() => {
        const v = document.querySelector('video');
        if (v && !v.paused) { v.pause(); return true; }
        return false;
      })()`;
    }
    if (action === 'next') {
      return `(document.querySelector('.next-button button') || document.querySelector('.next-button'))?.click()`;
    }
    if (action === 'prev') {
      return `(() => {
        const v = document.querySelector('video');
        if (v && v.currentTime > 3) { v.currentTime = 0; return true; }
        const b = document.querySelector('.previous-button button') || document.querySelector('.previous-button');
        if (b) { b.click(); return true; }
        return false;
      })()`;
    }
    if (action === 'seek') {
      const sec = Math.max(0, Number(value) || 0);
      return `(() => {
        const v = document.querySelector('video');
        if (v && Number.isFinite(v.duration) && v.duration > 0) {
          v.currentTime = Math.max(0, Math.min(v.duration, ${sec}));
          return true;
        }
        return false;
      })()`;
    }
  }
  if (deck === 'youtube') {
    if (action === 'playPause') {
      return `(() => {
        const b = document.querySelector('.ytp-play-button');
        if (b) { b.click(); return true; }
        const v = document.querySelector('video');
        if (v) { v.paused ? v.play().catch(()=>{}) : v.pause(); return true; }
        return false;
      })()`;
    }
    if (action === 'play') {
      return `(() => {
        const v = document.querySelector('video');
        if (v && !v.paused) return true;
        const b = document.querySelector('.ytp-play-button');
        if (b) { b.click(); return true; }
        if (v) { v.play().catch(()=>{}); return true; }
        return false;
      })()`;
    }
    if (action === 'pause') {
      return `(() => {
        const v = document.querySelector('video');
        if (v && !v.paused) { v.pause(); return true; }
        return false;
      })()`;
    }
    if (action === 'next') {
      return `(document.querySelector('.ytp-next-button'))?.click()`;
    }
    if (action === 'prev') {
      return `(() => {
        const v = document.querySelector('video');
        if (v && v.currentTime > 3) { v.currentTime = 0; return true; }
        const b = document.querySelector('.ytp-prev-button');
        if (b && b.offsetParent !== null) { b.click(); return true; }
        if (history.length > 1) { history.back(); return true; }
        return false;
      })()`;
    }
    if (action === 'seek') {
      const sec = Math.max(0, Number(value) || 0);
      return `(() => {
        const v = document.querySelector('video');
        if (v && Number.isFinite(v.duration) && v.duration > 0) {
          v.currentTime = Math.max(0, Math.min(v.duration, ${sec}));
          return true;
        }
        return false;
      })()`;
    }
  }
  return '';
}

/**
 * Merges incoming SMTC mediaState updates while preserving cached artwork
 * across lightweight `positionOnly` IPC heartbeats (where thumbnailDataUrl is omitted).
 */
export function mergeMediaState(prev, next, thumbCache) {
  if (!next) return prev;
  const cache = thumbCache instanceof Map ? thumbCache : null;

  const hydrate = (s, prevSessions) => {
    if (!s) return null;
    const key = s.thumbnailKey || '';
    if (s.thumbnailDataUrl) {
      if (cache) {
        if (cache.has(key)) {
          cache.delete(key);
        } else if (cache.size >= 8) {
          const oldest = cache.keys().next().value;
          if (oldest !== undefined) cache.delete(oldest);
        }
        if (key) cache.set(key, s.thumbnailDataUrl);
      }
      return s;
    }
    const cached = (key && cache?.get(key)) || prevSessions?.find((p) => p.thumbnailKey === key && p.thumbnailDataUrl)?.thumbnailDataUrl || null;
    return cached ? { ...s, thumbnailDataUrl: cached } : s;
  };

  const prevSessions = prev?.sessions || [];
  const sessions = Array.isArray(next.sessions) ? next.sessions.map((s) => hydrate(s, prevSessions)) : prevSessions;
  const activeSession = next.activeSession ? hydrate(next.activeSession, prevSessions) : null;

  return {
    ...next,
    activeSession,
    sessions
  };
}

export function isLightGoogleUrl(u) {
  try {
    const h = new URL(u).hostname.toLowerCase();
    return h.includes('consent.') || h.includes('accounts.') || h.includes('myaccount.');
  } catch {
    return false;
  }
}

export function sameMediaMeta(a, b) {
  if (a === b) return true;
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.artist === b.artist &&
    a.album === b.album &&
    a.isPlaying === b.isPlaying &&
    a.platformShort === b.platformShort &&
    a.platformLabel === b.platformLabel &&
    a.platformColor === b.platformColor
  );
}
