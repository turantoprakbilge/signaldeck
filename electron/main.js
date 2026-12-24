const {
  app,
  BrowserWindow,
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
const path = require('path');
const fs = require('fs');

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
const { MediaBridge } = require('./services/mediaBridge');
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
let authWindow = null;
let tray = null;
let isQuitting = false;
let scheduler = null;
let mediaBridge = null;
let trayTimer = null;
let lastTraySig = '';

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
      h === 'gds.google.com' ||
      h === 'open.spotify.com' ||
      h === 'accounts.spotify.com' ||
      h === 'login.spotify.com' ||
      h === 'challenge.spotify.com'
    );
  } catch {
    return false;
  }
}

function openAuthModal({ partition = 'persist:spotify', url = 'https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F', title = 'Sign In' } = {}) {
  // Google blocks embedded Electron BrowserWindow sign-in ("This browser or app may not be secure").
  // Redirect Google sign-in requests to SignalDeck's sanctioned Library / RFC 8252 browser OAuth flow.
  if (partition === 'persist:google_media' || /accounts\.google\.|accounts\.youtube\./i.test(url)) {
    broadcast('media:googleLoginHelp', { reason: 'electron-blocked' });
    return false;
  }
  const safePart = 'persist:spotify';
  if (!/^https:\/\//i.test(url)) return false;

  if (authWindow && !authWindow.isDestroyed()) {
    authWindow.loadURL(url);
    authWindow.focus();
    return true;
  }

  const partSession = session.fromPartition(safePart);
  partSession.setUserAgent(getCleanChromeUA());

  authWindow = new BrowserWindow({
    width: 520,
    height: 700,
    minWidth: 420,
    minHeight: 540,
    parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
    modal: false,
    autoHideMenuBar: true,
    backgroundColor: '#FFFFFF',
    title: `SignalDeck — ${title}`,
    icon: loadSafeIcon(ICON_PATH),
    webPreferences: {
      session: partSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  authWindow.webContents.setUserAgent(getCleanChromeUA());
  authWindow.loadURL(url);

  // Once Google/Spotify redirects back to the main music app, notify renderer & close modal smoothly
  const onNav = (_e, navUrl) => {
    try {
      const h = new URL(navUrl).hostname.toLowerCase();
      if (
        (safePart === 'persist:google_media' && (h === 'music.youtube.com' || h === 'www.youtube.com')) ||
        (safePart === 'persist:spotify' && h === 'open.spotify.com')
      ) {
        broadcast('media:authComplete', { partition: safePart, url: navUrl });
        if (authWindow && !authWindow.isDestroyed()) authWindow.close();
      }
    } catch {}
  };
  authWindow.webContents.on('did-navigate', onNav);
  authWindow.on('closed', () => {
    authWindow = null;
  });
  return true;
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
  mainWindow = new BrowserWindow({
    width: Math.min(wa.width, winCfg.width || 1560),
    height: Math.min(wa.height, winCfg.height || 940),
    minWidth: 1020,
    minHeight: 680,
    center: true,
    frame: false,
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
    if (mediaBridge && mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('media:updated', mediaBridge.getState());
    }
  };
  mainWindow.on('show', syncVisibleMedia);
  mainWindow.on('restore', syncVisibleMedia);
  mainWindow.on('hide', syncMediaBridgePolling);
  mainWindow.on('minimize', syncMediaBridgePolling);

  loadWindowContent(mainWindow, '');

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

  loadWindowContent(win, `widget=${type}`);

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

function openMediaPopout({ videoId, listId, title = 'SignalDeck Theater', kind = 'youtube' } = {}) {
  const params = new URLSearchParams({ widget: 'pip', kind: kind || 'youtube', title: String(title || 'Theater').slice(0, 80) });
  if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) params.set('v', videoId);
  if (listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId)) params.set('list', listId);
  if (!params.get('v') && !params.get('list')) return false;

  if (pipWindow && !pipWindow.isDestroyed()) {
    loadWindowContent(pipWindow, params.toString());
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
    minHeight: 220,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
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
  loadWindowContent(pipWindow, params.toString());
  pipWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  pipWindow.on('closed', () => {
    pipWindow = null;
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
    ...(mediaBridge?.getState()?.activeSession?.title
      ? [
          { type: 'separator' },
          {
            label: `${mediaBridge.getState().activeSession.isPlaying ? '♪' : '❚❚'} ${mediaBridge.getState().activeSession.platformShort}: ${mediaBridge.getState().activeSession.title.slice(0, 38)}`,
            enabled: false
          },
          {
            label: mediaBridge.getState().activeSession.isPlaying ? 'Pause Media' : 'Play Media',
            click: () => mediaBridge?.control('playPause')
          },
          {
            label: 'Next Track',
            click: () => mediaBridge?.control('next')
          },
          {
            label: 'Previous Track',
            click: () => mediaBridge?.control('prev')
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
  const activeMedia = mediaBridge?.getState()?.activeSession;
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
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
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
    return mediaBridge ? mediaBridge.getState() : { available: false, connected: false, sessions: [], activeSession: null };
  });

  ipcMain.handle('media:presets', () => {
    return {
      spotifyPresets: DEFAULT_SPOTIFY_PRESETS,
      ytMusicStations: DEFAULT_YTM_STATIONS,
      youtubeChannels: DEFAULT_YOUTUBE_CHANNELS
    };
  });

  ipcMain.handle('media:control', (_e, { action, value }) => {
    return mediaBridge ? mediaBridge.control(action, value) : false;
  });

  ipcMain.handle('media:selectSession', (_e, sessionId) => {
    return mediaBridge ? mediaBridge.selectSession(sessionId) : null;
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
  const partitions = ['persist:google_media', 'persist:spotify'];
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
            '*://*.google.com/*',
            '*://*.spotify.com/*'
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

  // Handle popups inside <webview> (keep Google/Spotify auth & internal links inside SignalDeck!)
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
          if (h.includes('spotify')) {
            openAuthModal({ partition: 'persist:spotify', url, title: 'Spotify Sign In' });
          } else {
            broadcast('media:googleLoginHelp', { reason: 'electron-blocked' });
          }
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
        } else if (h === 'accounts.spotify.com') {
          navEvent.preventDefault();
          openAuthModal({ partition: 'persist:spotify', url, title: 'Spotify Sign In' });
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
      broadcast('media:updated', state, { visibleOnly: Boolean(state.positionOnly) });
      const sig = `${state.activeSession?.isPlaying}|${state.activeSession?.title}`;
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
      app.quit();
    }, 6500);
  } else {
    scheduler.start();
    mediaBridge.start();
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
