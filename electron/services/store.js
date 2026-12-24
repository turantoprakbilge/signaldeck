const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.SIGNALDECK_DATA_DIR
  ? path.resolve(process.env.SIGNALDECK_DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');
const CACHE_PATH = path.join(DATA_DIR, 'cache.json');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');

const DEFAULT_CONFIG = {
  theme: 'broadsheet',
  aiModel: 'gemini-helium-low',
  workspaceView: 'cockpit',
  refreshIntervalMinutes: 60,
  autoRefreshEnabled: true,
  notificationsEnabled: true,
  alwaysOnTop: false,
  window: {
    maximized: true,
    width: 1560,
    height: 940
  },
  widgets: {
    media: true,
    briefing: true,
    artificialAnalysis: true,
    markets: true,
    lmarena: true,
    news: true,
    modelDrops: true
  },
  media: {
    activeTab: 'ytmusic',
    dockSide: 'right',
    dockWidth: 468,
    collapsed: false,
    expanded: false,
    ytmMode: 'app',
    ytMode: 'feed',
    spotifyMode: 'embed',
    playbackTarget: 'dock',
    lastSpotifyEmbed: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX5trt9i14X7j?utm_source=generator&theme=0',
    lastYtMusicId: 'rFZHOHl-L8A',
    lastYtMusicUrl: 'https://music.youtube.com/',
    lastYoutubeUrl: 'https://www.youtube.com/',
    showTicker: true,
    savedSpotify: [],
    savedYtMusic: [],
    savedYtmPlaylists: [],
    customYoutubeChannels: []
  },
  floatingWidgets: {
    benchmarks: {
      enabled: false,
      opacity: 0.96,
      x: null,
      y: null,
      width: 376,
      height: 416
    },
    news: {
      enabled: false,
      opacity: 0.96,
      x: null,
      y: null,
      width: 376,
      height: 268
    },
    markets: {
      enabled: false,
      opacity: 0.96,
      x: null,
      y: null,
      width: 376,
      height: 350
    },
    media: {
      enabled: false,
      opacity: 0.96,
      x: null,
      y: null,
      width: 382,
      height: 224
    }
  }
};

const DEFAULT_CACHE = {
  version: 2,
  lastUpdated: null,
  lastBenchmarksUpdated: null,
  lastNewsUpdated: null,
  lastBriefUpdated: null,
  benchmarks: {
    artificialAnalysis: {
      meta: { source: 'Artificial Analysis', indexVersion: 'Intelligence Index v5.1', totalModels: 0 },
      top10Intelligence: [],
      top10Families: [],
      top10Speed: [],
      top10Value: [],
      top10Cost: [],
      top10Latency: [],
      scatterModels: [],
      models: []
    },
    lmarena: { snapshotDate: null, previousDate: null, totalModels: 0, models: [] },
    openrouter: { totalModels: 0, models: [] },
    epoch: { totalModels: 0, recentDrops: [] }
  },
  markets: {
    crypto: [],
    stocks: [],
    fetchedAt: null
  },
  news: [],
  mediaFeeds: {
    videos: [],
    fetchedAt: null
  },
  hourlyBrief: null,
  bookmarkedIds: [],
  dismissedIds: [],
  stats: {
    lastRefreshDurationMs: 0,
    lastErrors: []
  }
};

let configMem = null;
let cacheMem = null;
let configDirty = false;
let cacheDirty = false;
let configWriteTimer = null;
let cacheWriteTimer = null;
let writeQueue = Promise.resolve();
let dirEnsured = false;

function ensureDir() {
  if (dirEnsured) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  dirEnsured = true;
}

const AA_TOP_KEYS = [
  'top10Intelligence',
  'top10Families',
  'top10Speed',
  'top10Value',
  'top10Cost',
  'top10Latency'
];

function dehydrateAA(aa) {
  if (!aa || !Array.isArray(aa.models) || aa.models.length === 0) return aa;
  const byId = new Map();
  for (const m of aa.models) {
    if (m && m.id) byId.set(m.id, m);
  }
  const canRefList = (list) =>
    Array.isArray(list) && list.every((it) => it && (typeof it === 'string' || (it.id && byId.has(it.id))));
  const out = { ...aa };
  for (const key of AA_TOP_KEYS) {
    if (canRefList(aa[key])) {
      out[key] = aa[key].map((it) => (typeof it === 'string' ? it : it.id));
    }
  }
  if (
    Array.isArray(aa.scatterModels) &&
    aa.scatterModels.every((it) => it && it.id && byId.has(it.id))
  ) {
    out.scatterModels = aa.scatterModels.map((it) => ({
      id: it.id,
      isParetoCost: Boolean(it.isParetoCost),
      isParetoSpeed: Boolean(it.isParetoSpeed)
    }));
  }
  return out;
}

function hydrateAA(aa) {
  if (!aa || !Array.isArray(aa.models) || aa.models.length === 0) return aa;
  const byId = new Map();
  for (const m of aa.models) {
    if (m && m.id) byId.set(m.id, m);
  }
  const out = { ...aa };
  for (const key of AA_TOP_KEYS) {
    const arr = aa[key];
    if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'string') {
      out[key] = arr
        .map((id, i) => {
          const base = byId.get(id);
          return base ? { ...base, rank: i + 1 } : null;
        })
        .filter(Boolean);
    }
  }
  if (
    Array.isArray(aa.scatterModels) &&
    aa.scatterModels.length > 0 &&
    aa.scatterModels[0] &&
    aa.scatterModels[0].intelligenceIndex === undefined &&
    aa.scatterModels[0].id
  ) {
    out.scatterModels = aa.scatterModels
      .map((ref) => {
        const base = byId.get(ref.id);
        return base
          ? {
              ...base,
              isParetoCost: Boolean(ref.isParetoCost),
              isParetoSpeed: Boolean(ref.isParetoSpeed)
            }
          : null;
      })
      .filter(Boolean);
  }
  return out;
}

function serializeCacheForDisk(cache) {
  if (!cache || !cache.benchmarks || !cache.benchmarks.artificialAnalysis) {
    return JSON.stringify(cache);
  }
  const slim = {
    ...cache,
    benchmarks: {
      ...cache.benchmarks,
      artificialAnalysis: dehydrateAA(cache.benchmarks.artificialAnalysis)
    }
  };
  return JSON.stringify(slim);
}

function atomicWriteTextSync(filePath, text) {
  ensureDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, text, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

async function atomicWriteTextAsync(filePath, text) {
  ensureDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  try {
    await fs.promises.writeFile(tmpPath, text, 'utf8');
    await fs.promises.rename(tmpPath, filePath);
  } catch (err) {
    try {
      await fs.promises.unlink(tmpPath);
    } catch {}
    throw err;
  }
}

function scheduleConfigFlush(delayMs = 150) {
  configDirty = true;
  if (configWriteTimer) clearTimeout(configWriteTimer);
  configWriteTimer = setTimeout(() => {
    configWriteTimer = null;
    if (!configDirty || !configMem) return;
    configDirty = false;
    const text = JSON.stringify(configMem, null, 2);
    writeQueue = writeQueue
      .then(() => atomicWriteTextAsync(CONFIG_PATH, text))
      .catch((err) => console.warn('[store] Async config write failed:', err.message));
  }, delayMs);
}

function scheduleCacheFlush(delayMs = 200) {
  cacheDirty = true;
  if (cacheWriteTimer) clearTimeout(cacheWriteTimer);
  cacheWriteTimer = setTimeout(() => {
    cacheWriteTimer = null;
    if (!cacheDirty || !cacheMem) return;
    cacheDirty = false;
    const text = serializeCacheForDisk(cacheMem);
    writeQueue = writeQueue
      .then(() => atomicWriteTextAsync(CACHE_PATH, text))
      .catch((err) => console.warn('[store] Async cache write failed:', err.message));
  }, delayMs);
}

function flushSync() {
  if (configWriteTimer) {
    clearTimeout(configWriteTimer);
    configWriteTimer = null;
  }
  if (cacheWriteTimer) {
    clearTimeout(cacheWriteTimer);
    cacheWriteTimer = null;
  }
  if (configDirty && configMem) {
    try {
      atomicWriteTextSync(CONFIG_PATH, JSON.stringify(configMem, null, 2));
      configDirty = false;
    } catch (err) {
      console.warn('[store] Sync config flush failed:', err.message);
    }
  }
  if (cacheDirty && cacheMem) {
    try {
      atomicWriteTextSync(CACHE_PATH, serializeCacheForDisk(cacheMem));
      cacheDirty = false;
    } catch (err) {
      console.warn('[store] Sync cache flush failed:', err.message);
    }
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return structuredClone(fallback);
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[store] Failed reading ${filePath}:`, err.message);
    return structuredClone(fallback);
  }
}

function deepMerge(target, source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return target;
  }
  const out = { ...target };
  for (const key of Object.keys(source)) {
    const sv = source[key];
    const tv = target[key];
    if (
      sv &&
      typeof sv === 'object' &&
      !Array.isArray(sv) &&
      tv &&
      typeof tv === 'object' &&
      !Array.isArray(tv)
    ) {
      out[key] = deepMerge(tv, sv);
    } else if (sv !== undefined) {
      out[key] = sv;
    }
  }
  return out;
}

function loadConfig() {
  if (configMem) return configMem;
  ensureDir();
  const saved = readJsonSafe(CONFIG_PATH, {});
  const merged = deepMerge(DEFAULT_CONFIG, saved);
  // Widevine DRM is unavailable in Electron, so disable unstable Spotify Web Library mode
  if (merged.media && merged.media.spotifyMode === 'web') {
    merged.media = { ...merged.media, spotifyMode: 'embed' };
  }
  configMem = merged;
  return configMem;
}

function saveConfig(patch) {
  const current = loadConfig();
  const merged = deepMerge(current, patch || {});
  const ri = Number(merged.refreshIntervalMinutes);
  merged.refreshIntervalMinutes = Number.isFinite(ri) ? Math.min(1440, Math.max(5, Math.round(ri))) : (current.refreshIntervalMinutes || 60);
  if (merged.floatingWidgets && typeof merged.floatingWidgets === 'object') {
    for (const k of Object.keys(merged.floatingWidgets)) {
      const fw = merged.floatingWidgets[k];
      if (fw && fw.opacity !== undefined) {
        const op = Number(fw.opacity);
        fw.opacity = Number.isFinite(op) ? Math.min(1, Math.max(0.4, op)) : 0.96;
      }
    }
  }
  configMem = merged;
  scheduleConfigFlush(150);
  return configMem;
}

function loadCache() {
  if (cacheMem) return cacheMem;
  ensureDir();
  const saved = readJsonSafe(CACHE_PATH, DEFAULT_CACHE);
  const merged = deepMerge(DEFAULT_CACHE, saved);
  if (merged.benchmarks?.artificialAnalysis) {
    merged.benchmarks.artificialAnalysis = hydrateAA(merged.benchmarks.artificialAnalysis);
  }
  cacheMem = merged;
  return cacheMem;
}

function saveCache(cache) {
  cacheMem = cache;
  scheduleCacheFlush(200);
  return cacheMem;
}

function toggleBookmark(id) {
  const cache = loadCache();
  const set = new Set(cache.bookmarkedIds || []);
  if (set.has(id)) {
    set.delete(id);
  } else {
    set.add(id);
  }
  cache.bookmarkedIds = Array.from(set);
  saveCache(cache);
  return cache.bookmarkedIds;
}

function toggleDismiss(id, dismissed = true) {
  const cache = loadCache();
  const set = new Set(cache.dismissedIds || []);
  if (dismissed) set.add(id);
  else set.delete(id);
  cache.dismissedIds = Array.from(set);
  saveCache(cache);
  return cache.dismissedIds;
}

function clearDismissed() {
  const cache = loadCache();
  cache.dismissedIds = [];
  saveCache(cache);
  return cache.dismissedIds;
}

process.on('exit', () => {
  flushSync();
});

module.exports = {
  DATA_DIR,
  CACHE_PATH,
  CONFIG_PATH,
  DEFAULT_CONFIG,
  DEFAULT_CACHE,
  loadConfig,
  saveConfig,
  loadCache,
  saveCache,
  flushSync,
  toggleBookmark,
  toggleDismiss,
  clearDismissed
};
