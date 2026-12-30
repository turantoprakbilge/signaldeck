const {
  app,
  BrowserWindow,
  WebContentsView,
  Tray,
  Menu,
  ipcMain,
  shell,
  screen,
  nativeImage,
  Notification,
  session,
  protocol
} = require('electron');
const http = require('http');
const path = require('path');
const fs = require('fs');

if (app.isPackaged && process.platform !== 'win32' && !process.env.SIGNALDECK_DATA_DIR) {
  try {
    process.env.SIGNALDECK_DATA_DIR = path.join(app.getPath('userData'), 'data');
  } catch {}
}

const { loadCache, saveCache, loadConfig, saveConfig, flushSync, toggleBookmark, toggleDismiss, clearDismissed } = require('./services/store');
const { RefreshScheduler } = require('./services/scheduler');
const {
  summarizeArticles,
  listAgyModels,
  askScreenAssistant,
  warmChatWorker,
  shutdownChatWorker,
  saveChatAttachment,
  getSafeMediaPath,
  cancelActiveChat,
  EXT_TO_MIME
} = require('./services/antigravitySummarizer');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'sdmedia',
    privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: true }
  }
]);
const { MediaBridge, getPreferredBrowserName } = require('./services/mediaBridge');
const {
  DEFAULT_SPOTIFY_PRESETS,
  DEFAULT_YTM_STATIONS,
  DEFAULT_YOUTUBE_CHANNELS,
  searchYouTubeMusic,
  searchYouTube,
  fetchYouTubePlaylist,
  fetchYouTubeChannelFeeds,
  resolveSpotifyInput,
  resolveYouTubeInput,
  resolveYouTubeChannelId
} = require('./services/mediaCatalog');
const {
  getGoogleAuthStatus,
  startGoogleOAuth,
  syncYouTubeLibrary,
  fetchOAuthPlaylistItems,
  disconnectGoogle
} = require('./services/googleOAuth');

const isSmokeTest = process.argv.includes('--smoke-test') || process.env.SIGNALDECK_SMOKE_TEST === '1';
const isDev = process.argv.includes('--dev') || Boolean(process.env.VITE_DEV_SERVER_URL);

const DIST_INDEX = path.join(__dirname, '..', 'dist', 'index.html');
const PRELOAD_PATH = path.join(__dirname, 'preload.js');
const ICON_ICO_PATH = path.join(__dirname, '..', 'assets', 'icon.ico');
const ICON_PATH = process.platform === 'win32' && fs.existsSync(ICON_ICO_PATH)
  ? ICON_ICO_PATH
  : path.join(__dirname, '..', 'assets', 'icon.png');
const TRAY_ICON_PATH = path.join(__dirname, '..', 'assets', 'tray.png');

let mainWindow = null;
let widgetWindows = { benchmarks: null, news: null, markets: null, media: null };
let pipWindow = null;
let pipView = null;
let pipServer = null;
let pipServerPort = 0;
let pipServerReady = null;
let tray = null;
let isQuitting = false;
let scheduler = null;
let mediaBridge = null;
let deckMediaSessions = [];
let selectedDeckSessionId = null;
let lastTraySig = '';
let trayTimer = null;

function normalizeMediaTitle(t) {
  return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function getMergedMediaState({ positionOnly = false } = {}) {
  const ext = mediaBridge ? mediaBridge.getState() : { available: false, connected: false, sessions: [], activeSession: null };
  const extSessions = Array.isArray(ext.sessions) ? ext.sessions : [];
  const deckSessions = Array.isArray(deckMediaSessions) ? deckMediaSessions : [];

  // Deduplicate if Windows SMTC mirrors the exact same playing title from our own embedded player
  const playingDeckTitles = new Set(
    deckSessions.filter((d) => d.isPlaying && d.title).map((d) => normalizeMediaTitle(d.title))
  );
  const filteredExt = extSessions.filter((s) => {
    const nt = normalizeMediaTitle(s.title);
    const looksLikeSelf = /electron|signaldeck/i.test(String(s.appId || ''));
    return !(looksLikeSelf && nt && playingDeckTitles.has(nt));
  });

  const sessions = [...deckSessions, ...filteredExt];
  let active = null;
  if (selectedDeckSessionId) {
    active = deckSessions.find((s) => s.id === selectedDeckSessionId) || null;
  } else if (ext.selectedSessionId) {
    active = filteredExt.find((s) => s.id === ext.selectedSessionId) || null;
  }
  if (!active) {
    active =
      deckSessions.find((s) => s.isPlaying) ||
      filteredExt.find((s) => s.isPlaying) ||
      deckSessions.find((s) => s.title) ||
      filteredExt.find((s) => s.isCurrent && s.title) ||
      filteredExt.find((s) => s.title) ||
      sessions[0] ||
      null;
  }

  return {
    available: Boolean(ext.available || deckSessions.length > 0),
    connected: Boolean(ext.connected || deckSessions.length > 0),
    activeSession: active,
    sessions,
    selectedSessionId: selectedDeckSessionId || ext.selectedSessionId || null,
    updatedAt: new Date().toISOString(),
    positionOnly: Boolean(positionOnly)
  };
}

function broadcastMergedMedia({ positionOnly = false, skipMain = false } = {}) {
  const merged = getMergedMediaState({ positionOnly });
  const targets = skipMain
    ? [widgetWindows.media]
    : [mainWindow, widgetWindows.benchmarks, widgetWindows.news, widgetWindows.markets, widgetWindows.media];
  for (const win of targets) {
    if (!win || win.isDestroyed() || !win.webContents || win.webContents.isDestroyed()) continue;
    if (positionOnly && (!win.isVisible() || win.isMinimized())) continue;
    win.webContents.send('media:updated', merged);
  }
  return merged;
}

function ensurePipServer() {
  if (pipServer && pipServerPort) return Promise.resolve(pipServerPort);
  if (pipServerReady) return pipServerReady;
  pipServerReady = new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url || '/', 'http://127.0.0.1');
        if (u.pathname !== '/embed') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const vRaw = u.searchParams.get('v') || '';
        const lRaw = u.searchParams.get('list') || '';
        const videoId = /^[A-Za-z0-9_-]{11}$/.test(vRaw) ? vRaw : '';
        const listId = /^[A-Za-z0-9_-]{10,64}$/.test(lRaw) ? lRaw : '';
        if (!videoId && !listId) {
          res.writeHead(400);
          res.end('Invalid media reference');
          return;
        }
        let embedSrc = '';
        if (videoId) {
          const qs = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', playsinline: '1' });
          if (listId) qs.set('list', listId);
          embedSrc = `https://www.youtube-nocookie.com/embed/${videoId}?${qs.toString()}`;
        } else {
          const qs = new URLSearchParams({ list: listId, autoplay: '1', rel: '0', modestbranding: '1' });
          embedSrc = `https://www.youtube-nocookie.com/embed/videoseries?${qs.toString()}`;
        }
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; frame-src https://www.youtube-nocookie.com https://www.youtube.com; style-src 'unsafe-inline';",
          'Referrer-Policy': 'strict-origin-when-cross-origin'
        });
        res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe src="${embedSrc}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`);
      } catch {
        res.writeHead(500);
        res.end('Error');
      }
    });
    server.on('error', (err) => {
      pipServerReady = null;
      reject(err);
    });
    server.listen(0, '127.0.0.1', () => {
      pipServer = server;
      pipServerPort = server.address().port;
      resolve(pipServerPort);
    });
  });
  return pipServerReady;
}

function stopPipServer() {
  if (pipServer) {
    try { pipServer.close(); } catch {}
    pipServer = null;
    pipServerPort = 0;
    pipServerReady = null;
  }
}

function syncMediaBridgePolling() {
  if (!mediaBridge) return;
  const mainHidden =
    !mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible() || mainWindow.isMinimized();
  const mediaWidgetOpen = Boolean(
    widgetWindows.media && !widgetWindows.media.isDestroyed() && widgetWindows.media.isVisible()
  );
  mediaBridge.setPollingPaused(mainHidden && !mediaWidgetOpen);
}

function getCleanChromeUA() {
  const chromeVer = process.versions.chrome || '134.0.0.0';
  if (process.platform === 'darwin') {
    return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
  }
  if (process.platform === 'linux') {
    const arch = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
    return `Mozilla/5.0 (X11; Linux ${arch}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
  }
  return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
}

function isAllowedInAppUrl(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    return (
      h === 'music.youtube.com' ||
      h === 'www.youtube.com' ||
      h === 'youtube.com' ||
      h === 'youtu.be' ||
      h === 'accounts.google.com' ||
      /^accounts\.google\.[a-z.]+$/.test(h) ||
      h === 'accounts.youtube.com' ||
      h === 'myaccount.google.com' ||
      h === 'consent.youtube.com' ||
      h === 'consent.google.com' ||
      h === 'gds.google.com'
    );
  } catch {
    return false;
  }
}

function openAuthModal({ partition = '', url = '' } = {}) {
  // Google blocks embedded Electron BrowserWindow sign-in ("This browser or app may not be secure").
  // Redirect Google sign-in requests to SignalDeck's sanctioned Library / RFC 8252 browser OAuth flow.
  if (partition === 'persist:google_media' || /accounts\.google\.|accounts\.youtube\./i.test(url)) {
    broadcast('media:googleLoginHelp', { reason: 'electron-blocked' });
    return false;
  }
  // Spotify Web Library is disabled because Electron lacks Widevine DRM; open Spotify externally instead.
  if (partition === 'persist:spotify' || /spotify\.com/i.test(url)) {
    shell.openExternal('https://open.spotify.com/').catch(() => {});
    return false;
  }
  return false;
}

// Prevent second instance from stealing tray (skip lock in smoke test)
if (!isSmokeTest) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      showMainWindow();
    });
  }
}

function getAppUrl(query = '') {
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    const base = process.env.VITE_DEV_SERVER_URL.replace(/\/$/, '');
    return query ? `${base}/?${query}` : base;
  }
  return null;
}

function loadWindowContent(win, widgetQuery = '') {
  const devUrl = getAppUrl(widgetQuery);
  if (devUrl) {
    win.loadURL(devUrl);
  } else if (fs.existsSync(DIST_INDEX)) {
    win.loadFile(DIST_INDEX, widgetQuery ? { search: `?${widgetQuery}` } : undefined);
  } else {
    console.error('[main] dist/index.html not found — run npm run build first');
    win.loadURL('data:text/html,<h2 style="font-family:sans-serif;color:#eee;background:#090b10;padding:32px">SignalDeck dist/ missing. Run <code>npm run build</code>.</h2>');
  }
}

function broadcast(channel, payload, { visibleOnly = false } = {}) {
  const targets = [
    mainWindow,
    widgetWindows.benchmarks,
    widgetWindows.news,
    widgetWindows.markets,
    widgetWindows.media
  ];
  for (const win of targets) {
    if (!win || win.isDestroyed() || !win.webContents || win.webContents.isDestroyed()) continue;
    if (visibleOnly && (!win.isVisible() || win.isMinimized())) continue;
    win.webContents.send(channel, payload);
  }
}

function loadSafeIcon(filePath) {
  if (fs.existsSync(filePath)) {
    const img = nativeImage.createFromPath(filePath);
    if (!img.isEmpty()) return img;
  }
  if (fs.existsSync(ICON_PATH)) {
    return nativeImage.createFromPath(ICON_PATH);
  }
  return nativeImage.createEmpty();
}

function createMainWindow() {
  const config = loadConfig();
  const winCfg = config.window || {};
  const wa = screen.getPrimaryDisplay().workArea;
  const isMac = process.platform === 'darwin';
  if (isMac && app.dock && fs.existsSync(ICON_PATH)) {
    try { app.dock.setIcon(ICON_PATH); } catch {}
  }
  mainWindow = new BrowserWindow({
    width: Math.min(wa.width, winCfg.width || 1560),
    height: Math.min(wa.height, winCfg.height || 940),
    minWidth: 1020,
    minHeight: 680,
    center: true,
    frame: isMac,
    transparent: false,
    backgroundColor: config.theme === 'carbon' ? '#0F0F0E' : '#F2EEE4',
    title: 'SignalDeck',
    icon: loadSafeIcon(ICON_PATH),
    alwaysOnTop: Boolean(config.alwaysOnTop),
    show: false,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true
    }
  });

  if (process.platform === 'win32' && typeof mainWindow.setAppDetails === 'function') {
    const appDir = path.join(__dirname, '..');
    const vbsPath = path.join(appDir, 'launch.vbs');
    const relaunchCmd = fs.existsSync(vbsPath)
      ? `"C:\\Windows\\System32\\wscript.exe" "${vbsPath}"`
      : `"${process.execPath}" "${appDir}"`;
    try {
      mainWindow.setAppDetails({
        appId: 'com.signaldeck.desktop',
        appIconPath: fs.existsSync(ICON_ICO_PATH) ? ICON_ICO_PATH : ICON_PATH,
        appIconIndex: 0,
        relaunchCommand: relaunchCmd,
        relaunchDisplayName: 'SignalDeck'
      });
    } catch {}
  }

  let shownOnce = false;
  let showFallbackTimer = null;
  const ensureShown = () => {
    if (isSmokeTest || shownOnce || !mainWindow || mainWindow.isDestroyed()) return;
    shownOnce = true;
    if (showFallbackTimer) {
      clearTimeout(showFallbackTimer);
      showFallbackTimer = null;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (winCfg.maximized !== false) mainWindow.maximize();
    mainWindow.show();
    mainWindow.focus();
  };

  mainWindow.once('ready-to-show', ensureShown);
  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(ensureShown, 150);
  });
  showFallbackTimer = setTimeout(ensureShown, 2500);

  let winSaveTimer = null;
  const persistWindowState = () => {
    if (isSmokeTest || !mainWindow || mainWindow.isDestroyed()) return;
    if (winSaveTimer) clearTimeout(winSaveTimer);
    winSaveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const maximized = mainWindow.isMaximized();
      const b = mainWindow.getNormalBounds ? mainWindow.getNormalBounds() : mainWindow.getBounds();
      saveConfig({ window: { maximized, width: b.width, height: b.height } });
    }, 500);
  };
  mainWindow.on('maximize', persistWindowState);
  mainWindow.on('unmaximize', persistWindowState);
  mainWindow.on('resize', persistWindowState);

  const syncVisibleMedia = () => {
    syncMediaBridgePolling();
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('media:updated', getMergedMediaState());
    }
  };
  mainWindow.on('show', syncVisibleMedia);
  mainWindow.on('restore', syncVisibleMedia);
  mainWindow.on('hide', syncMediaBridgePolling);
  mainWindow.on('minimize', syncMediaBridgePolling);

  const initTheme = config.theme === 'carbon' ? 'carbon' : 'broadsheet';
  loadWindowContent(mainWindow, `theme=${initTheme}`);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && !isSmokeTest) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    if (showFallbackTimer) {
      clearTimeout(showFallbackTimer);
      showFallbackTimer = null;
    }
    if (winSaveTimer) {
      clearTimeout(winSaveTimer);
      winSaveTimer = null;
    }
    mainWindow = null;
    syncMediaBridgePolling();
  });

  return mainWindow;
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function getDefaultWidgetBounds(type, wCfg) {
  const workArea = screen.getPrimaryDisplay().workArea;
  const width = wCfg.width || (type === 'media' ? 382 : 376);
  const height =
    wCfg.height ||
    (type === 'benchmarks' ? 416 : type === 'markets' ? 350 : type === 'media' ? 224 : 268);
  const margin = 18;
  const x =
    type === 'markets' || type === 'media'
      ? workArea.x + margin
      : workArea.x + workArea.width - width - margin;
  const y =
    type === 'media'
      ? workArea.y + workArea.height - height - margin
      : type === 'benchmarks' || type === 'markets'
      ? workArea.y + margin
      : workArea.y + margin + 416 + 14;
  return { x, y, width, height };
}

function createFloatingWidget(type) {
  if (widgetWindows[type] && !widgetWindows[type].isDestroyed()) {
    widgetWindows[type].showInactive();
    return widgetWindows[type];
  }

  const config = loadConfig();
  const wCfg = config.floatingWidgets?.[type] || {};
  const defaults = getDefaultWidgetBounds(type, wCfg);

  const hasSavedPos =
    typeof wCfg.x === 'number' &&
    typeof wCfg.y === 'number' &&
    Number.isFinite(wCfg.x) &&
    Number.isFinite(wCfg.y);

  const win = new BrowserWindow({
    x: hasSavedPos ? wCfg.x : defaults.x,
    y: hasSavedPos ? wCfg.y : defaults.y,
    width: defaults.width,
    height: defaults.height,
    minWidth: type === 'media' ? 300 : 260,
    minHeight: type === 'benchmarks' ? 280 : type === 'media' ? 186 : 170,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    show: false,
    focusable: true,
    title:
      type === 'benchmarks'
        ? 'SignalDeck — Benchmarks'
        : type === 'markets'
        ? 'SignalDeck — Markets'
        : type === 'media'
        ? 'SignalDeck — Media Deck'
        : 'SignalDeck — News Flash',
    icon: loadSafeIcon(ICON_PATH),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.setAlwaysOnTop(true, 'floating');
  if (typeof wCfg.opacity === 'number') {
    win.setOpacity(Math.max(0.4, Math.min(1, wCfg.opacity)));
  }

  const initTheme = loadConfig().theme === 'carbon' ? 'carbon' : 'broadsheet';
  loadWindowContent(win, `widget=${type}&theme=${initTheme}`);

  win.once('ready-to-show', () => {
    if (!isSmokeTest) {
      win.showInactive();
      if (type === 'media') syncMediaBridgePolling();
    }
  });

  let moveTimer = null;
  const persistBounds = () => {
    if (isSmokeTest || win.isDestroyed()) return;
    if (moveTimer) clearTimeout(moveTimer);
    moveTimer = setTimeout(() => {
      moveTimer = null;
      if (win.isDestroyed()) return;
      const b = win.getBounds();
      saveConfig({
        floatingWidgets: {
          [type]: { x: b.x, y: b.y, width: b.width, height: b.height }
        }
      });
    }, 350);
  };
  win.on('move', persistBounds);
  win.on('resize', persistBounds);

  win.on('closed', () => {
    if (moveTimer) {
      clearTimeout(moveTimer);
      moveTimer = null;
    }
    widgetWindows[type] = null;
    if (type === 'media') syncMediaBridgePolling();
  });

  widgetWindows[type] = win;
  return win;
}

function applyFloatingWidgetState(type, enabled) {
  if (enabled) {
    createFloatingWidget(type);
  } else if (widgetWindows[type] && !widgetWindows[type].isDestroyed()) {
    widgetWindows[type].close();
    widgetWindows[type] = null;
  }
  if (type === 'media') syncMediaBridgePolling();
}

function setFloatingWidgetEnabled(type, enabled) {
  const nextConfig = saveConfig({
    floatingWidgets: { [type]: { enabled: Boolean(enabled) } }
  });
  applyFloatingWidgetState(type, Boolean(enabled));
  updateTrayMenu();
  broadcast('config:updated', nextConfig);
  return nextConfig;
}

function layoutPipView() {
  if (!pipWindow || pipWindow.isDestroyed() || !pipView) return;
  const [w, h] = pipWindow.getContentSize();
  const topBar = 36;
  pipView.setBounds({ x: 1, y: topBar, width: Math.max(100, w - 2), height: Math.max(80, h - topBar - 1) });
}

async function openMediaPopout({ videoId, listId, title = 'SignalDeck Theater', kind = 'youtube' } = {}) {
  const safeVid = videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : '';
  const safeList = listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId) ? listId : '';
  if (!safeVid && !safeList) return false;

  const port = await ensurePipServer().catch(() => 0);
  if (!port) return false;

  const chromeParams = new URLSearchParams({
    widget: 'pip',
    kind: kind === 'ytmusic' ? 'ytmusic' : 'youtube',
    title: String(title || 'Theater').slice(0, 80)
  });
  if (safeVid) chromeParams.set('v', safeVid);
  if (safeList) chromeParams.set('list', safeList);

  const embedParams = new URLSearchParams();
  if (safeVid) embedParams.set('v', safeVid);
  if (safeList) embedParams.set('list', safeList);
  const embedPageUrl = `http://127.0.0.1:${port}/embed?${embedParams.toString()}`;

  if (pipWindow && !pipWindow.isDestroyed() && pipView) {
    loadWindowContent(pipWindow, chromeParams.toString());
    pipView.webContents.loadURL(embedPageUrl).catch(() => {});
    layoutPipView();
    pipWindow.show();
    pipWindow.focus();
    return true;
  }

  const wa = screen.getPrimaryDisplay().workArea;
  const width = 460;
  const height = 296;
  pipWindow = new BrowserWindow({
    x: wa.x + wa.width - width - 22,
    y: wa.y + wa.height - height - 22,
    width,
    height,
    minWidth: 320,
    minHeight: 216,
    frame: false,
    transparent: false,
    backgroundColor: '#0B0B0A',
    alwaysOnTop: true,
    skipTaskbar: false,
    resizable: true,
    hasShadow: true,
    title: `SignalDeck PiP — ${title}`,
    icon: loadSafeIcon(ICON_PATH),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  pipWindow.setAlwaysOnTop(true, 'floating');
  loadWindowContent(pipWindow, chromeParams.toString());

  pipView = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  pipView.setBackgroundColor('#000000');
  pipView.webContents.setUserAgent(getCleanChromeUA());
  pipView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  pipWindow.contentView.addChildView(pipView);
  layoutPipView();
  pipView.webContents.loadURL(embedPageUrl).catch(() => {});

  pipWindow.on('resize', layoutPipView);
  pipWindow.on('closed', () => {
    if (pipView) {
      try {
        if (!pipView.webContents.isDestroyed()) pipView.webContents.close();
      } catch {}
      pipView = null;
    }
    pipWindow = null;
    stopPipServer();
  });
  return true;
}

function syncFloatingWidgets() {
  const config = loadConfig();
  for (const type of ['benchmarks', 'news', 'markets', 'media']) {
    if (config.floatingWidgets?.[type]?.enabled) {
      createFloatingWidget(type);
    } else if (widgetWindows[type] && !widgetWindows[type].isDestroyed()) {
      widgetWindows[type].close();
      widgetWindows[type] = null;
    }
  }
}

function buildTrayMenu() {
  const config = loadConfig();
  const status = scheduler ? scheduler.getStatus() : { phase: 'idle', message: 'Ready' };
  const intervalLabel = config.autoRefreshEnabled
    ? `Auto-refresh: Every ${config.refreshIntervalMinutes || 60}m`
    : 'Auto-refresh: Paused';

  const activeTraySession = getMergedMediaState().activeSession;
  return Menu.buildFromTemplate([
    {
      label: 'Open SignalDeck',
      click: () => showMainWindow()
    },
    {
      label: status.isRefreshing ? `Refreshing... (${status.phase})` : 'Refresh Now',
      enabled: !status.isRefreshing,
      click: () => {
        if (scheduler) scheduler.runRefresh({ reason: 'tray' });
      }
    },
    { type: 'separator' },
    {
      label: 'Floating Benchmark Widget',
      type: 'checkbox',
      checked: Boolean(config.floatingWidgets?.benchmarks?.enabled),
      click: (item) => setFloatingWidgetEnabled('benchmarks', item.checked)
    },
    {
      label: 'Floating News Brief Widget',
      type: 'checkbox',
      checked: Boolean(config.floatingWidgets?.news?.enabled),
      click: (item) => setFloatingWidgetEnabled('news', item.checked)
    },
    {
      label: 'Floating Markets Widget',
      type: 'checkbox',
      checked: Boolean(config.floatingWidgets?.markets?.enabled),
      click: (item) => setFloatingWidgetEnabled('markets', item.checked)
    },
    {
      label: 'Floating Media Deck Widget',
      type: 'checkbox',
      checked: Boolean(config.floatingWidgets?.media?.enabled),
      click: (item) => setFloatingWidgetEnabled('media', item.checked)
    },
    ...(activeTraySession?.title
      ? [
          { type: 'separator' },
          {
            label: `${activeTraySession.isPlaying ? '♪' : '❚❚'} ${activeTraySession.platformShort}: ${activeTraySession.title.slice(0, 38)}`,
            enabled: false
          },
          {
            label: activeTraySession.isPlaying ? 'Pause Media' : 'Play Media',
            click: () => dispatchMediaControl('playPause')
          },
          {
            label: 'Next Track',
            click: () => dispatchMediaControl('next')
          },
          {
            label: 'Previous Track',
            click: () => dispatchMediaControl('prev')
          }
        ]
      : []),
    { type: 'separator' },
    {
      label: intervalLabel,
      enabled: false
    },
    {
      label: config.autoRefreshEnabled ? 'Pause Auto-Refresh' : 'Resume Auto-Refresh',
      click: () => {
        const next = saveConfig({ autoRefreshEnabled: !config.autoRefreshEnabled });
        if (scheduler) scheduler.scheduleNext();
        updateTrayMenu();
        broadcast('config:updated', next);
      }
    },
    { type: 'separator' },
    {
      label: 'Quit SignalDeck',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
}

function computeTraySignature() {
  const config = loadConfig();
  const status = scheduler ? scheduler.getStatus() : { isRefreshing: false, phase: 'idle' };
  const activeMedia = getMergedMediaState().activeSession;
  return [
    status.isRefreshing ? 1 : 0,
    status.phase || 'idle',
    config.autoRefreshEnabled ? 1 : 0,
    config.refreshIntervalMinutes || 60,
    config.floatingWidgets?.benchmarks?.enabled ? 1 : 0,
    config.floatingWidgets?.news?.enabled ? 1 : 0,
    config.floatingWidgets?.markets?.enabled ? 1 : 0,
    config.floatingWidgets?.media?.enabled ? 1 : 0,
    activeMedia?.isPlaying ? 1 : 0,
    activeMedia?.title || ''
  ].join('|');
}

function updateTrayMenu(force = false) {
  if (!tray || tray.isDestroyed()) return;
  if (force) {
    if (trayTimer) {
      clearTimeout(trayTimer);
      trayTimer = null;
    }
    lastTraySig = computeTraySignature();
    tray.setContextMenu(buildTrayMenu());
    return;
  }
  if (trayTimer) return;
  trayTimer = setTimeout(() => {
    trayTimer = null;
    if (!tray || tray.isDestroyed()) return;
    const sig = computeTraySignature();
    if (sig === lastTraySig) return;
    lastTraySig = sig;
    tray.setContextMenu(buildTrayMenu());
  }, 250);
}

function createTray() {
  // tray.png (16x16) auto-loads @1.25x (20), @1.5x (24), @2x (32), @2.5x (40), @3x (48) in Electron
  const icon = loadSafeIcon(TRAY_ICON_PATH);
  tray = new Tray(icon);
  tray.setToolTip('SignalDeck — AI Benchmarks & Intelligence');
  lastTraySig = computeTraySignature();
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', () => {
    showMainWindow();
  });
  tray.on('double-click', () => {
    showMainWindow();
  });
  return tray;
}

function dispatchMediaControl(action, value) {
  const allowed = new Set(['playPause', 'play', 'pause', 'next', 'prev', 'stop', 'seek']);
  if (!allowed.has(action)) return false;
  const active = getMergedMediaState().activeSession;
  if (active && typeof active.id === 'string' && active.id.startsWith('deck:')) {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('media:deckCommand', { deck: active.deck, action, value });
      return true;
    }
    return false;
  }
  return mediaBridge ? mediaBridge.control(action, value) : false;
}

function registerIpc() {
  ipcMain.handle('data:get', () => loadCache());

  ipcMain.handle('data:refresh', async (_e, opts) => {
    if (!scheduler) return loadCache();
    // Run asynchronously and return status so UI stays silky responsive
    scheduler.runRefresh({ reason: 'manual', forceBrief: Boolean(opts?.forceBrief) }).catch(() => {});
    return scheduler.getStatus();
  });

  ipcMain.handle('markets:refresh', async () => {
    if (!scheduler) return loadCache().markets;
    return await scheduler.runMarketsOnly();
  });

  ipcMain.handle('ai:models', () => {
    return listAgyModels();
  });

  ipcMain.handle('ai:warm', (_e, payload) => {
    const cfg = loadConfig();
    return warmChatWorker({
      model: payload?.model !== undefined ? payload.model : (cfg.aiModel || ''),
      webEnabled: payload?.webEnabled !== false,
      conversationId: payload?.conversationId || ''
    });
  });

  ipcMain.handle('ai:ask', async (e, payload) => {
    const cache = loadCache();
    const cfg = loadConfig();
    const requestId = payload?.requestId || '';
    const sender = e.sender;
    return await askScreenAssistant({
      question: payload?.question,
      history: payload?.history || [],
      screenContext: payload?.screenContext || {},
      model: payload?.model !== undefined ? payload.model : (cfg.aiModel || ''),
      conversationId: payload?.conversationId || '',
      attachments: payload?.attachments || [],
      webEnabled: payload?.webEnabled !== false,
      cache,
      onEvent: requestId
        ? (evt) => {
            if (!sender.isDestroyed()) {
              sender.send('ai:stream', { requestId, ...evt });
            }
          }
        : null
    });
  });

  ipcMain.handle('ai:upload', (_e, payload) => {
    return saveChatAttachment(payload || {});
  });

  ipcMain.handle('ai:cancel', () => {
    return { cancelled: cancelActiveChat() };
  });

  ipcMain.handle('scheduler:status', () => {
    return scheduler ? scheduler.getStatus() : { phase: 'idle', isRefreshing: false, nextRefreshAt: null };
  });

  ipcMain.handle('config:get', () => loadConfig());

  ipcMain.handle('config:update', (_e, patch) => {
    const prev = loadConfig();
    const prevFw = {
      benchmarks: Boolean(prev.floatingWidgets?.benchmarks?.enabled),
      news: Boolean(prev.floatingWidgets?.news?.enabled),
      markets: Boolean(prev.floatingWidgets?.markets?.enabled),
      media: Boolean(prev.floatingWidgets?.media?.enabled)
    };
    const next = saveConfig(patch || {});

    if (mainWindow && !mainWindow.isDestroyed() && patch?.alwaysOnTop !== undefined) {
      mainWindow.setAlwaysOnTop(Boolean(next.alwaysOnTop));
    }

    if (
      patch?.refreshIntervalMinutes !== undefined ||
      patch?.autoRefreshEnabled !== undefined
    ) {
      if (scheduler) scheduler.scheduleNext();
    }

    if (patch?.floatingWidgets) {
      for (const type of ['benchmarks', 'news', 'markets', 'media']) {
        const fwPatch = patch.floatingWidgets[type];
        if (!fwPatch) continue;
        if (fwPatch.enabled !== undefined && Boolean(fwPatch.enabled) !== prevFw[type]) {
          applyFloatingWidgetState(type, Boolean(fwPatch.enabled));
        }
        if (
          typeof fwPatch.opacity === 'number' &&
          widgetWindows[type] &&
          !widgetWindows[type].isDestroyed()
        ) {
          widgetWindows[type].setOpacity(Math.max(0.4, Math.min(1, fwPatch.opacity)));
        }
      }
    }

    updateTrayMenu();
    broadcast('config:updated', next);
    return next;
  });

  ipcMain.handle('widgets:toggle', (_e, { scope, id, enabled }) => {
    if (scope === 'floating') {
      return setFloatingWidgetEnabled(id, enabled);
    }
    const next = saveConfig({ widgets: { [id]: Boolean(enabled) } });
    broadcast('config:updated', next);
    return next;
  });

  ipcMain.handle('window:control', (event, action) => {
    const senderWin = BrowserWindow.fromWebContents(event.sender);
    if (action === 'open-main') {
      showMainWindow();
      return true;
    }
    if (!senderWin || senderWin.isDestroyed()) return false;
    switch (action) {
      case 'minimize':
        senderWin.minimize();
        break;
      case 'maximize':
        if (senderWin.isMaximized()) senderWin.unmaximize();
        else senderWin.maximize();
        break;
      case 'hide':
      case 'close-to-tray':
        senderWin.hide();
        break;
      case 'toggle-pin': {
        const nextPin = !senderWin.isAlwaysOnTop();
        senderWin.setAlwaysOnTop(nextPin);
        if (senderWin === mainWindow) {
          const next = saveConfig({ alwaysOnTop: nextPin });
          broadcast('config:updated', next);
        }
        break;
      }
      case 'close-widget':
        if (senderWin === widgetWindows.benchmarks) setFloatingWidgetEnabled('benchmarks', false);
        else if (senderWin === widgetWindows.news) setFloatingWidgetEnabled('news', false);
        else if (senderWin === widgetWindows.markets) setFloatingWidgetEnabled('markets', false);
        else if (senderWin === widgetWindows.media) setFloatingWidgetEnabled('media', false);
        else senderWin.close();
        break;
      case 'quit':
        isQuitting = true;
        app.quit();
        break;
      default:
        break;
    }
    return true;
  });

  ipcMain.handle('shell:openExternal', (_e, url) => {
    if (typeof url === 'string' && /^(?:https?:\/\/|mailto:)/i.test(url)) {
      return shell.openExternal(url);
    }
    return false;
  });

  ipcMain.handle('data:bookmark', (_e, id) => {
    const ids = toggleBookmark(id);
    broadcast('data:bookmarks', ids);
    return ids;
  });

  ipcMain.handle('data:dismiss', (_e, { id, dismissed }) => {
    const ids = toggleDismiss(id, dismissed);
    broadcast('data:dismissed', ids);
    return ids;
  });

  ipcMain.handle('data:dismissClear', () => {
    const ids = clearDismissed();
    broadcast('data:dismissed', ids);
    return ids;
  });

  // Media Deck IPC (Spotify, YouTube Music, YouTube & Live SMTC)
  ipcMain.handle('media:state', () => {
    return getMergedMediaState();
  });

  ipcMain.handle('media:presets', () => {
    return {
      spotifyPresets: DEFAULT_SPOTIFY_PRESETS,
      ytMusicStations: DEFAULT_YTM_STATIONS,
      youtubeChannels: DEFAULT_YOUTUBE_CHANNELS,
      browserName: getPreferredBrowserName()
    };
  });

  ipcMain.handle('media:control', (_e, { action, value }) => {
    return dispatchMediaControl(action, value);
  });

  ipcMain.handle('media:selectSession', (_e, sessionId) => {
    if (typeof sessionId === 'string' && sessionId.startsWith('deck:')) {
      selectedDeckSessionId = sessionId;
      if (mediaBridge) mediaBridge.selectedSessionId = null;
      const merged = broadcastMergedMedia({ positionOnly: false });
      updateTrayMenu();
      return merged;
    }
    selectedDeckSessionId = null;
    if (mediaBridge) mediaBridge.selectSession(sessionId);
    const merged = broadcastMergedMedia({ positionOnly: false });
    updateTrayMenu();
    return merged;
  });

  ipcMain.on('media:reportDeckState', (_e, payload) => {
    const incoming = Array.isArray(payload?.sessions) ? payload.sessions : [];
    const safeSessions = incoming
      .filter((s) => s && (s.deck === 'ytmusic' || s.deck === 'youtube') && (s.title || s.isPlaying))
      .slice(0, 2)
      .map((s) => {
        const isYtm = s.deck === 'ytmusic';
        const isPlaying = Boolean(s.isPlaying ?? s.playing);
        return {
          id: `deck:${s.deck}`,
          deck: s.deck,
          appId: 'SignalDeck',
          isCurrent: isPlaying,
          platform: s.deck,
          platformLabel: isYtm ? 'YouTube Music' : 'YouTube',
          platformShort: isYtm ? 'YT MUSIC' : 'YOUTUBE',
          platformColor: isYtm ? '#FF0033' : '#FF4D1C',
          status: isPlaying ? 'Playing' : 'Paused',
          isPlaying,
          title: String(s.title || '').slice(0, 180),
          artist: String(s.artist || '').slice(0, 140),
          album: s.isAd ? 'Ad playing' : '',
          positionSec: Math.max(0, Number(s.positionSec) || 0),
          durationSec: Math.max(0, Number(s.durationSec) || 0),
          canPlayPause: true,
          canNext: true,
          canPrev: true,
          canSeek: Boolean(s.canSeek && Number(s.durationSec) > 0),
          thumbnailKey: String(s.thumb || ''),
          thumbnailDataUrl: typeof s.thumb === 'string' && /^https:\/\//i.test(s.thumb) ? s.thumb : null
        };
      });
    const prevSig = deckMediaSessions.map((d) => `${d.id}|${d.isPlaying}|${d.title}|${d.artist}|${d.thumbnailKey}`).join(';;');
    const nextSig = safeSessions.map((d) => `${d.id}|${d.isPlaying}|${d.title}|${d.artist}|${d.thumbnailKey}`).join(';;');
    const posOnly = Boolean(payload?.positionOnly && prevSig === nextSig);
    deckMediaSessions = safeSessions;
    if (selectedDeckSessionId && !safeSessions.some((s) => s.id === selectedDeckSessionId)) {
      selectedDeckSessionId = null;
    }
    broadcastMergedMedia({ positionOnly: posOnly, skipMain: posOnly });
    if (!posOnly) updateTrayMenu();
  });

  ipcMain.handle('media:launch', (_e, { platform, url, mode }) => {
    return mediaBridge ? mediaBridge.launchApp(platform, url, mode || 'app') : false;
  });

  ipcMain.handle('media:searchYTM', async (_e, { query, filter }) => {
    return await searchYouTubeMusic(query, filter || 'songs');
  });

  ipcMain.handle('media:searchYT', async (_e, { query }) => {
    return await searchYouTube(query);
  });

  ipcMain.handle('media:feeds', () => {
    const cache = loadCache();
    return cache.mediaFeeds || { videos: [], fetchedAt: null };
  });

  ipcMain.handle('media:refreshFeeds', async () => {
    const cfg = loadConfig();
    const custom = Array.isArray(cfg?.media?.customYoutubeChannels) ? cfg.media.customYoutubeChannels : [];
    const merged = [...DEFAULT_YOUTUBE_CHANNELS];
    for (const c of custom) {
      if (c?.id && !merged.some((x) => x.id === c.id)) merged.push(c);
    }
    const feeds = await fetchYouTubeChannelFeeds(merged);
    const cache = loadCache();
    cache.mediaFeeds = feeds;
    saveCache(cache);
    broadcast('media:feedsUpdated', feeds);
    return feeds;
  });

  ipcMain.handle('media:resolveSpotify', async (_e, input) => {
    return await resolveSpotifyInput(input);
  });

  ipcMain.handle('media:resolveYouTube', async (_e, input) => {
    return await resolveYouTubeInput(input);
  });

  ipcMain.handle('media:resolveChannel', async (_e, { input, category }) => {
    return await resolveYouTubeChannelId(input, category || 'AI / TECH');
  });

  ipcMain.handle('media:openPopout', (_e, payload) => {
    return openMediaPopout(payload || {});
  });

  ipcMain.handle('media:openAuth', (_e, payload) => {
    return openAuthModal(payload || {});
  });

  ipcMain.handle('media:clearSession', async (_e, partition) => {
    const allowed = new Set(['persist:google_media', 'persist:spotify']);
    if (!allowed.has(partition)) return false;
    try {
      const partSess = session.fromPartition(partition);
      await partSess.clearStorageData();
      await partSess.clearCache();
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('media:ua', () => getCleanChromeUA());

  ipcMain.handle('media:fetchPlaylist', async (_e, input) => {
    return await fetchYouTubePlaylist(input);
  });

  ipcMain.handle('google:status', () => getGoogleAuthStatus());

  ipcMain.handle('google:connect', async (_e, creds) => {
    const res = await startGoogleOAuth(creds || {});
    broadcast('google:updated', getGoogleAuthStatus());
    return res;
  });

  ipcMain.handle('google:sync', async () => {
    const res = await syncYouTubeLibrary();
    broadcast('google:updated', getGoogleAuthStatus());
    return res;
  });

  ipcMain.handle('google:playlistItems', async (_e, playlistId) => {
    return await fetchOAuthPlaylistItems(playlistId, 50);
  });

  ipcMain.handle('google:disconnect', async () => {
    const res = await disconnectGoogle();
    broadcast('google:updated', getGoogleAuthStatus());
    return res;
  });
}

function configureMediaPartitions() {
  const ua = getCleanChromeUA();
  const partitions = ['persist:google_media'];
  for (const part of partitions) {
    try {
      const s = session.fromPartition(part);
      s.setUserAgent(ua);
      s.setPermissionRequestHandler((_wc, permission, callback) => {
        const allow = new Set(['media', 'mediaKeySystem', 'fullscreen', 'clipboard-sanitized-write', 'notifications', 'pointerLock']);
        callback(allow.has(permission));
      });
      s.setPermissionCheckHandler((_wc, permission) => {
        const allow = new Set(['media', 'mediaKeySystem', 'fullscreen', 'clipboard-sanitized-write', 'notifications']);
        return allow.has(permission);
      });
      s.webRequest.onBeforeSendHeaders(
        {
          urls: [
            '*://*.youtube.com/*',
            '*://*.youtube-nocookie.com/*',
            '*://*.google.com/*'
          ],
          types: ['mainFrame', 'subFrame', 'xhr']
        },
        (details, callback) => {
          const headers = details.requestHeaders;
          const uaVal = headers['User-Agent'] || headers['user-agent'] || '';
          if (uaVal && /Electron/i.test(uaVal)) {
            const nextHeaders = { ...headers };
            if (nextHeaders['User-Agent']) nextHeaders['User-Agent'] = ua;
            if (nextHeaders['user-agent']) nextHeaders['user-agent'] = ua;
            callback({ requestHeaders: nextHeaders });
            return;
          }
          callback({ requestHeaders: headers });
        }
      );
    } catch (err) {
      console.warn(`[main] Partition setup error (${part}):`, err.message);
    }
  }

  // Handle popups inside <webview> (keep Google/YouTube links safe & block dead-end login pages)
  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() !== 'webview') return;
    contents.setUserAgent(ua);
    try {
      // Throttles timers/rAF inside hidden non-playing webviews while keeping unmuted audio active
      contents.setBackgroundThrottling(true);
    } catch {}
    contents.setWindowOpenHandler(({ url }) => {
      if (isAllowedInAppUrl(url)) {
        const h = (() => {
          try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
        })();
        if (h.includes('accounts.') || h.includes('consent.') || h.includes('login.') || h.includes('myaccount.')) {
          broadcast('media:googleLoginHelp', { reason: 'electron-blocked' });
        } else {
          contents.loadURL(url);
        }
        return { action: 'deny' };
      }
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    // Intercept direct Google Sign-In clicks so users never hit Google's
    // "Couldn't sign you in — This browser or app may not be secure" Electron dead-end.
    contents.on('will-navigate', (navEvent, url) => {
      try {
        const h = new URL(url).hostname.toLowerCase();
        if (h === 'accounts.google.com' || /^accounts\.google\.[a-z.]+$/.test(h) || h === 'accounts.youtube.com') {
          navEvent.preventDefault();
          broadcast('media:googleLoginHelp', { reason: 'electron-blocked' });
        }
      } catch {}
    });
  });
}

function configureEmbedHeaders() {
  try {
    session.defaultSession.setUserAgent(getCleanChromeUA());
    session.defaultSession.webRequest.onBeforeSendHeaders(
      {
        urls: [
          'https://www.youtube-nocookie.com/embed/*',
          'https://www.youtube.com/embed/*',
          'https://www.youtube-nocookie.com/api/*',
          'https://www.youtube.com/s/player/*'
        ],
        types: ['mainFrame', 'subFrame', 'xhr']
      },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        const ref = headers.Referer || headers.referer || '';
        if (!ref || ref.startsWith('file://') || ref.includes('signaldeck.app')) {
          headers.Referer = 'https://www.youtube.com/';
          headers.Origin = 'https://www.youtube.com';
        }
        callback({ requestHeaders: headers });
      }
    );
  } catch (err) {
    console.warn('[main] Could not register embed Referer header rule:', err.message);
  }
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.signaldeck.desktop');
  try {
    protocol.handle('sdmedia', async (request) => {
      try {
        const u = new URL(request.url);
        const filename = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
        const filePath = getSafeMediaPath(filename);
        if (!filePath || !fs.existsSync(filePath)) {
          return new Response('Not Found', { status: 404 });
        }
        const ext = path.extname(filePath).toLowerCase();
        const data = await fs.promises.readFile(filePath);
        return new Response(data, {
          status: 200,
          headers: {
            'Content-Type': EXT_TO_MIME[ext] || 'application/octet-stream',
            'Cache-Control': 'private, max-age=3600'
          }
        });
      } catch {
        return new Response('Bad Request', { status: 400 });
      }
    });
  } catch (err) {
    console.warn('[main] Could not register sdmedia protocol:', err.message);
  }
  configureEmbedHeaders();
  configureMediaPartitions();

  let lastTrayMediaTitle = '';
  mediaBridge = new MediaBridge({
    onUpdate: (state) => {
      const merged = broadcastMergedMedia({ positionOnly: Boolean(state.positionOnly) });
      const sig = `${merged.activeSession?.isPlaying}|${merged.activeSession?.title}`;
      if (sig !== lastTrayMediaTitle) {
        lastTrayMediaTitle = sig;
        updateTrayMenu();
      }
    }
  });

  scheduler = new RefreshScheduler({
    onProgress: (status) => {
      broadcast('refresh:progress', status);
      updateTrayMenu();
    },
    onStateChange: (status) => {
      broadcast('refresh:progress', status);
      updateTrayMenu();
    },
    onMarketsUpdate: (markets) => {
      broadcast('markets:updated', markets);
    },
    onComplete: (cache, meta) => {
      broadcast('data:updated', cache);
      updateTrayMenu();
      const config = loadConfig();
      if (
        !isSmokeTest &&
        config.notificationsEnabled &&
        meta?.reason === 'scheduled' &&
        meta?.newlySummarizedCount > 0 &&
        Notification.isSupported()
      ) {
        const top = cache.news?.[0];
        new Notification({
          title: `SignalDeck: ${meta.newlySummarizedCount} new briefed stories`,
          body: top ? `${top.title} — ${top.whyItMatters}` : 'Hourly AI benchmarks & news updated.',
          icon: loadSafeIcon(ICON_PATH)
        }).show();
      }
    }
  });

  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {
        label: app.name,
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' }
        ]
      },
      { role: 'editMenu' },
      { role: 'viewMenu' },
      { role: 'windowMenu' }
    ]));
  }

  registerIpc();
  createMainWindow();
  syncFloatingWidgets();
  createTray();

  if (isSmokeTest) {
    // Instantiate all 4 floating widgets + PiP in hidden smoke mode without touching config.json
    for (const type of ['benchmarks', 'news', 'markets', 'media']) {
      if (!widgetWindows[type] || widgetWindows[type].isDestroyed()) {
        createFloatingWidget(type);
      }
    }
    const smokePip = new BrowserWindow({
      width: 360,
      height: 240,
      frame: false,
      transparent: true,
      show: false,
      webPreferences: {
        preload: PRELOAD_PATH,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    loadWindowContent(smokePip, 'widget=pip&title=Smoke');

    const cache = loadCache();
    const errors = [];
    const watchWin = (label, win) => {
      if (!win) return;
      win.webContents.on('did-fail-load', (_e, code, desc) => {
        errors.push(`${label} did-fail-load ${code}: ${desc}`);
      });
      win.webContents.on('preload-error', (_e, _preloadPath, err) => {
        errors.push(`${label} preload-error: ${err?.message || err}`);
      });
      win.webContents.on('console-message', (event) => {
        if (event && event.level === 'error') {
          errors.push(`${label} console-error: ${event.message}`);
        }
      });
    };
    watchWin('main', mainWindow);
    watchWin('widget:benchmarks', widgetWindows.benchmarks);
    watchWin('widget:news', widgetWindows.news);
    watchWin('widget:markets', widgetWindows.markets);
    watchWin('widget:media', widgetWindows.media);
    watchWin('widget:pip', smokePip);

    setTimeout(() => {
      const report = {
        smokeOk: errors.length === 0,
        mainWindowReady: Boolean(mainWindow && !mainWindow.isDestroyed()),
        benchmarkWidgetReady: Boolean(widgetWindows.benchmarks && !widgetWindows.benchmarks.isDestroyed()),
        newsWidgetReady: Boolean(widgetWindows.news && !widgetWindows.news.isDestroyed()),
        marketsWidgetReady: Boolean(widgetWindows.markets && !widgetWindows.markets.isDestroyed()),
        mediaWidgetReady: Boolean(widgetWindows.media && !widgetWindows.media.isDestroyed()),
        pipWidgetReady: Boolean(smokePip && !smokePip.isDestroyed()),
        trayReady: Boolean(tray && !tray.isDestroyed()),
        cacheLoaded: Boolean(cache && cache.lastUpdated),
        aaCount: cache?.benchmarks?.artificialAnalysis?.top10Intelligence?.length || 0,
        lmarenaCount: cache?.benchmarks?.lmarena?.totalModels || 0,
        cryptoCount: cache?.markets?.crypto?.length || 0,
        stocksCount: cache?.markets?.stocks?.length || 0,
        newsCount: cache?.news?.length || 0,
        errors
      };
      console.log('SIGNALDECK_SMOKE_REPORT=' + JSON.stringify(report));
      if (!smokePip.isDestroyed()) smokePip.destroy();
      isQuitting = true;
      app.exit(errors.length === 0 ? 0 : 1);
    }, 6500);
  } else {
    scheduler.start();
    mediaBridge.start();
  }
});

app.on('activate', () => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  if (trayTimer) {
    clearTimeout(trayTimer);
    trayTimer = null;
  }
  if (scheduler) scheduler.stop();
  if (mediaBridge) mediaBridge.stop();
  stopPipServer();
  shutdownChatWorker();
  flushSync();
});

app.on('will-quit', () => {
  flushSync();
});

app.on('window-all-closed', () => {
  // Keep alive in tray unless explicitly quitting
  if (isQuitting || isSmokeTest) {
    app.quit();
  }
});
