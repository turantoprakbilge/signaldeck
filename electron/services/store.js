const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const CACHE_PATH = path.join(DATA_DIR, 'cache.json');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');

const DEFAULT_CONFIG = {
  theme: 'broadsheet',
  refreshIntervalMinutes: 60,
  autoRefreshEnabled: true,
  notificationsEnabled: true,
  alwaysOnTop: false,
  widgets: {
    briefing: true,
    artificialAnalysis: true,
    markets: true,
    lmarena: true,
    news: true,
    modelDrops: true
  },
  floatingWidgets: {
    benchmarks: {
      enabled: true,
      opacity: 0.96,
      x: null,
      y: null,
      width: 376,
      height: 416
    },
    news: {
      enabled: true,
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
  hourlyBrief: null,
  bookmarkedIds: [],
  dismissedIds: [],
  stats: {
    lastRefreshDurationMs: 0,
    lastErrors: []
  }
};

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function atomicWriteJson(filePath, data) {
  ensureDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return structuredClone(fallback);
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed;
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
  ensureDir();
  const saved = readJsonSafe(CONFIG_PATH, {});
  return deepMerge(DEFAULT_CONFIG, saved);
}

function saveConfig(patch) {
  const current = loadConfig();
  const next = deepMerge(current, patch || {});
  atomicWriteJson(CONFIG_PATH, next);
  return next;
}

function loadCache() {
  ensureDir();
  const saved = readJsonSafe(CACHE_PATH, DEFAULT_CACHE);
  return deepMerge(DEFAULT_CACHE, saved);
}

function saveCache(cache) {
  atomicWriteJson(CACHE_PATH, cache);
  return cache;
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
  toggleBookmark,
  toggleDismiss
};
