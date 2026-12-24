/**
 * Official Google OAuth 2.0 Loopback Flow (RFC 8252) for YouTube Data API v3.
 *
 * Uses the user's real default system browser + temporary http://127.0.0.1:<port>
 * loopback listener with PKCE (S256). Tokens are encrypted via Electron safeStorage
 * (Windows DPAPI) before writing to disk. Never touches embedded webviews or browser cookies.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { shell, safeStorage } = require('electron');

const DATA_DIR = process.env.SIGNALDECK_DATA_DIR
  ? path.resolve(process.env.SIGNALDECK_DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');
const AUTH_PATH = path.join(DATA_DIR, 'google-auth.json');
const LIB_CACHE_PATH = path.join(DATA_DIR, 'google-library.json');
const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

let activeServer = null;
let authMem = null;
let authMemLoadedAt = 0;
const AUTH_MEM_TTL_MS = 60 * 1000;

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function base64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encryptSecret(plain) {
  if (!plain) return '';
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return 'enc:' + safeStorage.encryptString(String(plain)).toString('base64');
    }
  } catch {}
  console.warn('[googleOAuth] safeStorage encryption unavailable; falling back to base64 encoding.');
  return 'raw:' + Buffer.from(String(plain), 'utf8').toString('base64');
}

function decryptSecret(stored) {
  if (!stored || typeof stored !== 'string') return '';
  try {
    if (stored.startsWith('enc:') && safeStorage && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(stored.slice(4), 'base64'));
    }
    if (stored.startsWith('raw:')) {
      return Buffer.from(stored.slice(4), 'base64').toString('utf8');
    }
  } catch {}
  return '';
}

function readAuth() {
  if (authMem !== null && Date.now() - authMemLoadedAt < AUTH_MEM_TTL_MS) {
    return authMem;
  }
  try {
    if (!fs.existsSync(AUTH_PATH)) {
      authMem = null;
      authMemLoadedAt = Date.now();
      return null;
    }
    const raw = JSON.parse(fs.readFileSync(AUTH_PATH, 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    authMem = {
      clientId: raw.clientId || '',
      clientSecret: decryptSecret(raw.clientSecretEnc),
      accessToken: decryptSecret(raw.accessTokenEnc),
      refreshToken: decryptSecret(raw.refreshTokenEnc),
      expiresAt: Number(raw.expiresAt) || 0,
      channelTitle: raw.channelTitle || '',
      likesPlaylistId: raw.likesPlaylistId || '',
      connectedAt: raw.connectedAt || null
    };
    authMemLoadedAt = Date.now();
    return authMem;
  } catch {
    return null;
  }
}

function writeAuth(data) {
  ensureDir(AUTH_PATH);
  const stored = {
    clientId: data.clientId || '',
    clientSecretEnc: encryptSecret(data.clientSecret || ''),
    accessTokenEnc: encryptSecret(data.accessToken || ''),
    refreshTokenEnc: encryptSecret(data.refreshToken || ''),
    expiresAt: Number(data.expiresAt) || 0,
    channelTitle: data.channelTitle || '',
    likesPlaylistId: data.likesPlaylistId || '',
    connectedAt: data.connectedAt || new Date().toISOString()
  };
  const tmp = `${AUTH_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(stored, null, 2), 'utf8');
  fs.renameSync(tmp, AUTH_PATH);
  authMem = {
    clientId: data.clientId || '',
    clientSecret: data.clientSecret || '',
    accessToken: data.accessToken || '',
    refreshToken: data.refreshToken || '',
    expiresAt: Number(data.expiresAt) || 0,
    channelTitle: data.channelTitle || '',
    likesPlaylistId: data.likesPlaylistId || '',
    connectedAt: stored.connectedAt
  };
  authMemLoadedAt = Date.now();
}

function readLibraryCache() {
  try {
    if (!fs.existsSync(LIB_CACHE_PATH)) return { playlists: [], fetchedAt: null };
    const parsed = JSON.parse(fs.readFileSync(LIB_CACHE_PATH, 'utf8'));
    return {
      playlists: Array.isArray(parsed?.playlists) ? parsed.playlists : [],
      fetchedAt: parsed?.fetchedAt || null
    };
  } catch {
    return { playlists: [], fetchedAt: null };
  }
}

function writeLibraryCache(lib) {
  ensureDir(LIB_CACHE_PATH);
  const tmp = `${LIB_CACHE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(lib, null, 2), 'utf8');
  fs.renameSync(tmp, LIB_CACHE_PATH);
}

async function fetchJson(url, opts = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

async function exchangeToken(params) {
  const body = new URLSearchParams(params);
  const res = await fetchJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  if (!res.ok || !res.json?.access_token) {
    const msg = res.json?.error_description || res.json?.error || `HTTP ${res.status}`;
    throw new Error(`Google token exchange failed: ${msg}`);
  }
  return res.json;
}

async function getValidAccessToken() {
  const auth = readAuth();
  if (!auth || !auth.clientId) throw new Error('Google account not connected.');
  if (auth.accessToken && auth.expiresAt > Date.now() + 60_000) {
    return auth.accessToken;
  }
  if (!auth.refreshToken) {
    throw new Error('Session expired — reconnect your Google account in Library.');
  }
  const params = {
    client_id: auth.clientId,
    refresh_token: auth.refreshToken,
    grant_type: 'refresh_token'
  };
  if (auth.clientSecret) params.client_secret = auth.clientSecret;
  const tok = await exchangeToken(params);
  auth.accessToken = tok.access_token;
  auth.expiresAt = Date.now() + (Number(tok.expires_in) || 3500) * 1000;
  writeAuth(auth);
  return auth.accessToken;
}

async function ytGet(endpoint, queryParams = {}) {
  const token = await getValidAccessToken();
  const u = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [k, v] of Object.entries(queryParams)) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  const res = await fetchJson(u.toString(), {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    const msg = res.json?.error?.message || `YouTube API HTTP ${res.status}`;
    throw new Error(msg);
  }
  return res.json || {};
}

async function fetchOAuthPlaylistItems(playlistId, maxItems = 50) {
  if (!playlistId) return { ok: false, error: 'Missing playlist ID', tracks: [] };
  try {
    const tracks = [];
    let pageToken = '';
    while (tracks.length < maxItems) {
      const page = await ytGet('playlistItems', {
        part: 'snippet,contentDetails',
        playlistId,
        maxResults: Math.min(50, maxItems - tracks.length),
        pageToken
      });
      for (const it of page.items || []) {
        const sn = it.snippet || {};
        const vid = it.contentDetails?.videoId || sn.resourceId?.videoId;
        if (!vid || sn.title === 'Deleted video' || sn.title === 'Private video') continue;
        const thumbs = sn.thumbnails || {};
        tracks.push({
          videoId: vid,
          title: sn.title || vid,
          artist: (sn.videoOwnerChannelTitle || '').replace(/\s*-\s*Topic$/i, '') || 'YouTube Music',
          thumbnail: thumbs.medium?.url || thumbs.default?.url || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
          url: `https://music.youtube.com/watch?v=${vid}&list=${playlistId}`
        });
      }
      if (!page.nextPageToken) break;
      pageToken = page.nextPageToken;
    }
    return { ok: true, playlistId, tracks };
  } catch (err) {
    return { ok: false, playlistId, error: err.message, tracks: [] };
  }
}

async function syncYouTubeLibrary() {
  try {
    const auth = readAuth();
    if (!auth || !auth.refreshToken) {
      return { ok: false, error: 'Google account not connected.' };
    }

    // 1) Fetch user's channel title & special playlists (Liked Music/Videos)
    let channelTitle = auth.channelTitle || '';
    let likesPlaylistId = auth.likesPlaylistId || '';
    try {
      const ch = await ytGet('channels', { part: 'snippet,contentDetails', mine: 'true' });
      const item = ch.items?.[0];
      if (item) {
        channelTitle = item.snippet?.title || channelTitle;
        likesPlaylistId = item.contentDetails?.relatedPlaylists?.likes || likesPlaylistId;
        auth.channelTitle = channelTitle;
        auth.likesPlaylistId = likesPlaylistId;
        writeAuth(auth);
      }
    } catch {}

    // 2) Fetch all playlists owned by the user (public, unlisted, AND private!)
    const playlists = [];
    if (likesPlaylistId) {
      playlists.push({
        id: likesPlaylistId,
        listId: likesPlaylistId,
        title: 'Liked Music / Videos',
        privacy: 'private',
        itemCount: null,
        thumbnail: null,
        url: `https://music.youtube.com/playlist?list=${likesPlaylistId}`,
        source: 'google-oauth',
        isLikes: true
      });
    }

    let pageToken = '';
    for (let guard = 0; guard < 4; guard++) {
      const res = await ytGet('playlists', {
        part: 'snippet,contentDetails,status',
        mine: 'true',
        maxResults: 50,
        pageToken
      });
      for (const pl of res.items || []) {
        const sn = pl.snippet || {};
        const thumbs = sn.thumbnails || {};
        playlists.push({
          id: pl.id,
          listId: pl.id,
          title: sn.title || 'Untitled Playlist',
          privacy: pl.status?.privacyStatus || 'private',
          itemCount: Number(pl.contentDetails?.itemCount ?? 0),
          thumbnail: thumbs.medium?.url || thumbs.high?.url || thumbs.default?.url || null,
          url: `https://music.youtube.com/playlist?list=${pl.id}`,
          source: 'google-oauth'
        });
      }
      if (!res.nextPageToken) break;
      pageToken = res.nextPageToken;
    }

    const lib = {
      channelTitle,
      playlists,
      fetchedAt: new Date().toISOString()
    };
    writeLibraryCache(lib);
    return { ok: true, ...lib, status: getGoogleAuthStatus() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function getGoogleAuthStatus() {
  const auth = readAuth();
  const lib = readLibraryCache();
  const cid = auth?.clientId || '';
  return {
    connected: Boolean(auth?.refreshToken || (auth?.accessToken && auth.expiresAt > Date.now())),
    hasClientId: Boolean(cid),
    clientIdPreview: cid ? `${cid.slice(0, 12)}...${cid.slice(-18)}` : '',
    channelTitle: auth?.channelTitle || lib.channelTitle || '',
    connectedAt: auth?.connectedAt || null,
    fetchedAt: lib.fetchedAt || null,
    playlists: lib.playlists || []
  };
}

function stopActiveServer() {
  if (activeServer) {
    try { activeServer.close(); } catch {}
    activeServer = null;
  }
}

function startGoogleOAuth({ clientId, clientSecret } = {}) {
  const cid = String(clientId || '').trim();
  const csec = String(clientSecret || '').trim();
  if (!cid || !cid.includes('.apps.googleusercontent.com')) {
    return Promise.resolve({
      ok: false,
      error: 'Enter a valid Google OAuth Desktop Client ID (ends with .apps.googleusercontent.com).'
    });
  }

  stopActiveServer();

  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      stopActiveServer();
      resolve(payload);
    };

    const verifier = base64Url(crypto.randomBytes(32));
    const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
    const expectedState = base64Url(crypto.randomBytes(16));
    let redirectUri = '';

    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url || '/', `http://127.0.0.1`);
        if (u.pathname !== '/oauth2callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const err = u.searchParams.get('error');
        const state = u.searchParams.get('state');
        const code = u.searchParams.get('code');

        if (err || !code || state !== expectedState) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<html><body style="font-family:system-ui;background:#111;color:#f4f1ea;padding:40px"><h2>SignalDeck Sign-In Cancelled</h2><p>' + String(err || 'Invalid state or missing code').replace(/[<>&]/g, '') + '</p><p>You can close this tab.</p></body></html>');
          return finish({ ok: false, error: err || 'OAuth state mismatch.' });
        }

        const tokenParams = {
          client_id: cid,
          code,
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri
        };
        if (csec) tokenParams.client_secret = csec;

        const tok = await exchangeToken(tokenParams);
        writeAuth({
          clientId: cid,
          clientSecret: csec,
          accessToken: tok.access_token,
          refreshToken: tok.refresh_token || '',
          expiresAt: Date.now() + (Number(tok.expires_in) || 3500) * 1000,
          connectedAt: new Date().toISOString()
        });

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body style="font-family:system-ui;background:#111;color:#f4f1ea;padding:40px;text-align:center"><h2 style="color:#10B981">&#10003; Connected to SignalDeck</h2><p>Your YouTube Music &amp; YouTube playlists are syncing now. You can close this browser tab.</p></body></html>');

        const synced = await syncYouTubeLibrary();
        return finish(synced.ok ? synced : { ok: true, status: getGoogleAuthStatus(), warn: synced.error });
      } catch (e) {
        try {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<html><body style="font-family:system-ui;background:#111;color:#f4f1ea;padding:40px"><h2 style="color:#FF4D1C">Token Error</h2><p>' + String(e.message).replace(/[<>&]/g, '') + '</p></body></html>');
        } catch {}
        return finish({ ok: false, error: e.message });
      }
    });

    const timeoutTimer = setTimeout(() => {
      finish({ ok: false, error: 'Google sign-in timed out (3 minutes).' });
    }, 180_000);

    server.on('error', (err) => finish({ ok: false, error: err.message }));
    server.listen(0, '127.0.0.1', () => {
      activeServer = server;
      const addr = server.address();
      redirectUri = `http://127.0.0.1:${addr.port}/oauth2callback`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', cid);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', SCOPE);
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');
      authUrl.searchParams.set('state', expectedState);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      shell.openExternal(authUrl.toString()).catch((err) => {
        finish({ ok: false, error: `Could not open default browser: ${err.message}` });
      });
    });
  });
}

async function disconnectGoogle() {
  stopActiveServer();
  const auth = readAuth();
  authMem = null;
  authMemLoadedAt = 0;
  if (auth?.refreshToken || auth?.accessToken) {
    const tok = auth.refreshToken || auth.accessToken;
    fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tok)}`, {
      method: 'POST',
      signal: AbortSignal.timeout(10000)
    }).catch(() => {});
  }
  try { if (fs.existsSync(AUTH_PATH)) fs.unlinkSync(AUTH_PATH); } catch {}
  try { if (fs.existsSync(LIB_CACHE_PATH)) fs.unlinkSync(LIB_CACHE_PATH); } catch {}
  return { ok: true, status: getGoogleAuthStatus() };
}

module.exports = {
  getGoogleAuthStatus,
  startGoogleOAuth,
  syncYouTubeLibrary,
  fetchOAuthPlaylistItems,
  disconnectGoogle
};
