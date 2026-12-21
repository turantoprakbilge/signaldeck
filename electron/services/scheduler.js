/**
 * Hourly Auto-Refresh Scheduler & Pipeline Orchestrator
 */

const { loadCache, saveCache, loadConfig } = require('./store');
const { fetchAllBenchmarks } = require('./benchmarksFetcher');
const { fetchNews } = require('./newsFetcher');
const { summarizeArticles, generateHourlyBrief } = require('./antigravitySummarizer');

class RefreshScheduler {
  constructor({ onProgress, onComplete, onStateChange } = {}) {
    this.onProgress = onProgress || (() => {});
    this.onComplete = onComplete || (() => {});
    this.onStateChange = onStateChange || (() => {});
    this.timer = null;
    this.running = false;
    this.nextRefreshAt = null;
    this.status = {
      phase: 'idle',
      message: 'Ready',
      current: 0,
      total: 0,
      isRefreshing: false,
      nextRefreshAt: null
    };
  }

  getStatus() {
    return { ...this.status, nextRefreshAt: this.nextRefreshAt, isRefreshing: this.running };
  }

  emitProgress(payload) {
    this.status = {
      ...this.status,
      ...payload,
      isRefreshing: this.running,
      nextRefreshAt: this.nextRefreshAt
    };
    this.onProgress(this.getStatus());
  }

  scheduleNext(customDelayMs) {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const config = loadConfig();
    if (!config.autoRefreshEnabled) {
      this.nextRefreshAt = null;
      this.onStateChange(this.getStatus());
      return;
    }
    const intervalMs = Math.max(5, config.refreshIntervalMinutes || 60) * 60 * 1000;
    const delay = typeof customDelayMs === 'number' ? Math.max(1000, customDelayMs) : intervalMs;
    this.nextRefreshAt = new Date(Date.now() + delay).toISOString();
    this.timer = setTimeout(() => {
      this.runRefresh({ reason: 'scheduled' }).catch(() => {});
    }, delay);
    this.onStateChange(this.getStatus());
  }

  start() {
    const config = loadConfig();
    const cache = loadCache();
    const intervalMs = Math.max(5, config.refreshIntervalMinutes || 60) * 60 * 1000;

    if (!cache.lastUpdated) {
      this.nextRefreshAt = new Date(Date.now() + 2000).toISOString();
      this.timer = setTimeout(() => {
        this.runRefresh({ reason: 'initial-empty-cache' }).catch(() => {});
      }, 1500);
      this.onStateChange(this.getStatus());
      return;
    }

    const ageMs = Date.now() - Date.parse(cache.lastUpdated);
    if (config.autoRefreshEnabled && ageMs >= intervalMs) {
      this.nextRefreshAt = new Date(Date.now() + 3000).toISOString();
      this.timer = setTimeout(() => {
        this.runRefresh({ reason: 'stale-cache' }).catch(() => {});
      }, 2500);
      this.onStateChange(this.getStatus());
    } else {
      this.scheduleNext(Math.max(10000, intervalMs - ageMs));
    }
  }

  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  async runRefresh({ reason = 'manual', forceBrief = false } = {}) {
    if (this.running) {
      return loadCache();
    }
    this.running = true;
    const startedAt = Date.now();
    const errors = [];
    const cache = loadCache();

    try {
      this.emitProgress({ phase: 'starting', message: `Refreshing intelligence (${reason})...`, current: 0, total: 0 });

      // 1. Fetch benchmarks & news feeds in parallel
      const [benchRes, newsRes] = await Promise.all([
        fetchAllBenchmarks((p) => this.emitProgress(p)),
        fetchNews({ limit: 15 }, (p) => this.emitProgress(p))
      ]);

      if (benchRes.errors?.length) errors.push(...benchRes.errors);
      if (newsRes.errors?.length) errors.push(...newsRes.errors);

      // Persist fresh benchmarks right away
      let benchmarksChanged = false;
      if (benchRes.lmarena) {
        if (benchRes.lmarena.models[0]?.model !== cache.benchmarks?.lmarena?.models?.[0]?.model) {
          benchmarksChanged = true;
        }
        cache.benchmarks.lmarena = benchRes.lmarena;
      }
      if (benchRes.swebench) {
        cache.benchmarks.swebench = benchRes.swebench;
      }
      if (benchRes.openrouter) {
        cache.benchmarks.openrouter = benchRes.openrouter;
      }
      if (benchRes.epoch) {
        cache.benchmarks.epoch = benchRes.epoch;
      }
      if (benchRes.pareto) {
        cache.benchmarks.pareto = benchRes.pareto;
      }
      cache.lastBenchmarksUpdated = new Date().toISOString();

      // 2. Summarize only NEW articles with local Antigravity (`agy.exe`)
      let summaryResult = {
        articles: cache.news || [],
        newlySummarizedCount: 0,
        reusedCount: 0,
        fallbackCount: 0,
        errors: []
      };

      if (newsRes.articles.length > 0) {
        summaryResult = await summarizeArticles(
          newsRes.articles,
          cache.news || [],
          (p) => this.emitProgress(p)
        );
        if (summaryResult.errors?.length) errors.push(...summaryResult.errors);
        cache.news = summaryResult.articles;
        cache.lastNewsUpdated = new Date().toISOString();
      }

      // 3. Regenerate hourly executive brief if new articles arrived, benchmarks shifted, or missing
      if (
        forceBrief ||
        !cache.hourlyBrief ||
        summaryResult.newlySummarizedCount > 0 ||
        benchmarksChanged
      ) {
        cache.hourlyBrief = await generateHourlyBrief(
          cache.news,
          cache.benchmarks,
          (p) => this.emitProgress(p)
        );
        cache.lastBriefUpdated = new Date().toISOString();
      }

      const nowIso = new Date().toISOString();
      cache.lastUpdated = nowIso;
      cache.stats = {
        lastRefreshDurationMs: Date.now() - startedAt,
        lastErrors: errors,
        newlySummarizedCount: summaryResult.newlySummarizedCount,
        reusedCount: summaryResult.reusedCount,
        fallbackCount: summaryResult.fallbackCount,
        feedCounts: newsRes.feedCounts
      };

      saveCache(cache);
      this.running = false;
      this.scheduleNext();
      this.emitProgress({
        phase: 'idle',
        message: 'Updated just now',
        current: 0,
        total: 0,
        lastUpdated: nowIso
      });
      this.onComplete(cache, {
        reason,
        newlySummarizedCount: summaryResult.newlySummarizedCount,
        errors
      });
      return cache;
    } catch (err) {
      this.running = false;
      errors.push(err.message);
      cache.stats = {
        ...(cache.stats || {}),
        lastRefreshDurationMs: Date.now() - startedAt,
        lastErrors: errors
      };
      saveCache(cache);
      this.scheduleNext();
      this.emitProgress({
        phase: 'error',
        message: `Refresh error: ${err.message.slice(0, 60)}`
      });
      this.onComplete(cache, { reason, error: err.message });
      return cache;
    }
  }
}

module.exports = { RefreshScheduler };
