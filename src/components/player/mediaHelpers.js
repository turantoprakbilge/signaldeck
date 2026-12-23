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
