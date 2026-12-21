const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  shell,
  screen,
  nativeImage,
  Notification
} = require('electron');
const path = require('path');
const fs = require('fs');

const { loadCache, loadConfig, saveConfig, toggleBookmark, toggleDismiss } = require('./services/store');
const { RefreshScheduler } = require('./services/scheduler');

const isSmokeTest = process.argv.includes('--smoke-test') || process.env.SIGNALDECK_SMOKE_TEST === '1';
const isDev = process.argv.includes('--dev') || Boolean(process.env.VITE_DEV_SERVER_URL);

const DIST_INDEX = path.join(__dirname, '..', 'dist', 'index.html');
const PRELOAD_PATH = path.join(__dirname, 'preload.js');
const ICON_PATH = path.join(__dirname, '..', 'assets', 'icon.png');
const TRAY_ICON_PATH = path.join(__dirname, '..', 'assets', 'tray.png');

let mainWindow = null;
let widgetWindows = { benchmarks: null, news: null, markets: null };
let tray = null;
let isQuitting = false;
let scheduler = null;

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

function broadcast(channel, payload) {
  const targets = [mainWindow, widgetWindows.benchmarks, widgetWindows.news, widgetWindows.markets];
  for (const win of targets) {
    if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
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
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1020,
    minHeight: 680,
    frame: false,
    transparent: false,
    backgroundColor: config.theme === 'carbon' ? '#0F0F0E' : '#F2EEE4',
    title: 'SignalDeck',
    icon: loadSafeIcon(ICON_PATH),
    alwaysOnTop: Boolean(config.alwaysOnTop),
    show: !isSmokeTest,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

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
    mainWindow = null;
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
  const width = wCfg.width || 376;
  const height =
    wCfg.height || (type === 'benchmarks' ? 416 : type === 'markets' ? 350 : 268);
  const margin = 18;
  const x =
    type === 'markets'
      ? workArea.x + margin
      : workArea.x + workArea.width - width - margin;
  const y =
    type === 'benchmarks' || type === 'markets'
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
    minWidth: 260,
    minHeight: type === 'benchmarks' ? 280 : 170,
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
        : 'SignalDeck — News Flash',
    icon: loadSafeIcon(ICON_PATH),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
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
    }
  });

  let moveTimer = null;
  const persistBounds = () => {
    if (moveTimer) clearTimeout(moveTimer);
    moveTimer = setTimeout(() => {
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
    widgetWindows[type] = null;
  });

  widgetWindows[type] = win;
  return win;
}

function setFloatingWidgetEnabled(type, enabled) {
  const nextConfig = saveConfig({
    floatingWidgets: { [type]: { enabled: Boolean(enabled) } }
  });
  if (enabled) {
    createFloatingWidget(type);
  } else if (widgetWindows[type] && !widgetWindows[type].isDestroyed()) {
    widgetWindows[type].close();
    widgetWindows[type] = null;
  }
  updateTrayMenu();
  broadcast('config:updated', nextConfig);
  return nextConfig;
}

function syncFloatingWidgets() {
  const config = loadConfig();
  for (const type of ['benchmarks', 'news', 'markets']) {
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

function updateTrayMenu() {
  if (tray && !tray.isDestroyed()) {
    tray.setContextMenu(buildTrayMenu());
  }
}

function createTray() {
  const icon = loadSafeIcon(TRAY_ICON_PATH);
  tray = new Tray(icon);
  tray.setToolTip('SignalDeck — AI Benchmarks & Intelligence');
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

  ipcMain.handle('scheduler:status', () => {
    return scheduler ? scheduler.getStatus() : { phase: 'idle', isRefreshing: false, nextRefreshAt: null };
  });

  ipcMain.handle('config:get', () => loadConfig());

  ipcMain.handle('config:update', (_e, patch) => {
    const prev = loadConfig();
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
      for (const type of ['benchmarks', 'news', 'markets']) {
        const fwPatch = patch.floatingWidgets[type];
        if (!fwPatch) continue;
        if (fwPatch.enabled !== undefined && fwPatch.enabled !== prev.floatingWidgets?.[type]?.enabled) {
          setFloatingWidgetEnabled(type, fwPatch.enabled);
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
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.signaldeck.desktop');

  scheduler = new RefreshScheduler({
    onProgress: (status) => {
      broadcast('refresh:progress', status);
      updateTrayMenu();
    },
    onStateChange: (status) => {
      broadcast('refresh:progress', status);
      updateTrayMenu();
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

    setTimeout(() => {
      const report = {
        smokeOk: errors.length === 0,
        mainWindowReady: Boolean(mainWindow && !mainWindow.isDestroyed()),
        benchmarkWidgetReady: Boolean(widgetWindows.benchmarks && !widgetWindows.benchmarks.isDestroyed()),
        newsWidgetReady: Boolean(widgetWindows.news && !widgetWindows.news.isDestroyed()),
        marketsWidgetReady: Boolean(widgetWindows.markets && !widgetWindows.markets.isDestroyed()),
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
      isQuitting = true;
      app.quit();
    }, 6500);
  } else {
    scheduler.start();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  if (scheduler) scheduler.stop();
});

app.on('window-all-closed', () => {
  // Keep alive in tray unless explicitly quitting
  if (isQuitting || isSmokeTest) {
    app.quit();
  }
});
