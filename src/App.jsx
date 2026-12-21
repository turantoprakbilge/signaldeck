import React, { useEffect, useState, useCallback } from 'react';
import TitleBar from './components/TitleBar';
import SignalTicker from './components/SignalTicker';
import BriefingWidget from './components/BriefingWidget';
import LMArenaWidget from './components/LMArenaWidget';
import SweBenchWidget from './components/SweBenchWidget';
import ParetoScatterWidget from './components/ParetoScatterWidget';
import NewsFeedWidget from './components/NewsFeedWidget';
import ModelDropsWidget from './components/ModelDropsWidget';
import WidgetDrawer from './components/WidgetDrawer';

const DEFAULT_CONFIG = {
  refreshIntervalMinutes: 60,
  autoRefreshEnabled: true,
  notificationsEnabled: true,
  alwaysOnTop: false,
  widgets: {
    briefing: true,
    lmarena: true,
    swebench: true,
    pareto: true,
    news: true,
    modelDrops: true
  },
  floatingWidgets: {
    benchmarks: { enabled: true, opacity: 0.94 },
    news: { enabled: true, opacity: 0.94 }
  }
};

export default function App() {
  const [data, setData] = useState(null);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [status, setStatus] = useState({ phase: 'idle', isRefreshing: false, message: 'Ready', nextRefreshAt: null });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;

    Promise.all([api.getData(), api.getConfig(), api.getSchedulerStatus()]).then(([d, c, s]) => {
      if (d) setData(d);
      if (c) setConfig(c);
      if (s) setStatus(s);
    });

    const unsubs = [
      api.onDataUpdated((next) => setData(next)),
      api.onConfigUpdated((next) => setConfig(next)),
      api.onRefreshProgress((next) => setStatus(next)),
      api.onBookmarksUpdated((ids) =>
        setData((prev) => (prev ? { ...prev, bookmarkedIds: ids } : prev))
      ),
      api.onDismissedUpdated((ids) =>
        setData((prev) => (prev ? { ...prev, dismissedIds: ids } : prev))
      )
    ];

    return () => unsubs.forEach((u) => typeof u === 'function' && u());
  }, []);

  const handleRefresh = useCallback((opts = {}) => {
    window.signalDeck?.refreshData(opts);
  }, []);

  const handleToggleInApp = useCallback(async (id, enabled) => {
    const next = await window.signalDeck?.toggleWidget('app', id, enabled);
    if (next) setConfig(next);
  }, []);

  const handleToggleFloating = useCallback(async (id, enabled) => {
    const next = await window.signalDeck?.toggleWidget('floating', id, enabled);
    if (next) setConfig(next);
  }, []);

  const handleUpdateConfig = useCallback(async (patch) => {
    const next = await window.signalDeck?.updateConfig(patch);
    if (next) setConfig(next);
  }, []);

  const handleBookmark = useCallback(async (id) => {
    const ids = await window.signalDeck?.toggleBookmark(id);
    if (ids) setData((prev) => (prev ? { ...prev, bookmarkedIds: ids } : prev));
  }, []);

  const handleDismiss = useCallback(async (id, dismissed) => {
    const ids = await window.signalDeck?.toggleDismiss(id, dismissed);
    if (ids) setData((prev) => (prev ? { ...prev, dismissedIds: ids } : prev));
  }, []);

  const w = config?.widgets || DEFAULT_CONFIG.widgets;
  const lmarena = data?.benchmarks?.lmarena;
  const swebench = data?.benchmarks?.swebench;
  const openrouter = data?.benchmarks?.openrouter;
  const epoch = data?.benchmarks?.epoch;
  const pareto = data?.benchmarks?.pareto;
  const news = data?.news || [];

  const anyVisible = Object.values(w).some((v) => v !== false);

  return (
    <div className="mc-backdrop flex h-screen w-screen flex-col overflow-hidden text-slate-100">
      <TitleBar
        status={status}
        config={config}
        lastUpdated={data?.lastUpdated}
        nowMs={nowMs}
        onRefresh={() => handleRefresh()}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        drawerOpen={drawerOpen}
        onToggleFloating={handleToggleFloating}
      />

      <SignalTicker lmarena={lmarena} swebench={swebench} news={news} />

      {/* Main Bento Scroll Container */}
      <main className="flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto max-w-[1600px] space-y-5">
          {/* Active Sync Banner */}
          {status?.isRefreshing && (
            <div className="flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-[12px] text-amber-100">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 animate-ping rounded-full bg-amber-400" />
                <span className="font-medium">{status.message || 'Synchronizing intelligence feeds...'}</span>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                {status.phase}
              </span>
            </div>
          )}

          {/* Widget 1: Antigravity Hourly Briefing */}
          {w.briefing !== false && (
            <BriefingWidget
              brief={data?.hourlyBrief}
              stats={data?.stats}
              isRefreshing={status?.isRefreshing}
              onForceBrief={() => handleRefresh({ forceBrief: true })}
            />
          )}

          {/* Row 2: LMArena + SWE-bench */}
          {(w.lmarena !== false || w.swebench !== false) && (
            <div
              className={`grid gap-5 ${
                w.lmarena !== false && w.swebench !== false ? 'lg:grid-cols-12' : 'grid-cols-1'
              }`}
            >
              {w.lmarena !== false && (
                <div className={`${w.swebench !== false ? 'lg:col-span-7' : ''} min-h-[430px]`}>
                  <LMArenaWidget data={lmarena} />
                </div>
              )}
              {w.swebench !== false && (
                <div className={`${w.lmarena !== false ? 'lg:col-span-5' : ''} min-h-[430px]`}>
                  <SweBenchWidget data={swebench} />
                </div>
              )}
            </div>
          )}

          {/* Row 3: Pareto Scatter + Frontier Model Radar */}
          {(w.pareto !== false || w.modelDrops !== false) && (
            <div
              className={`grid gap-5 ${
                w.pareto !== false && w.modelDrops !== false ? 'lg:grid-cols-12' : 'grid-cols-1'
              }`}
            >
              {w.pareto !== false && (
                <div className={`${w.modelDrops !== false ? 'lg:col-span-8' : ''} min-h-[360px]`}>
                  <ParetoScatterWidget data={pareto} />
                </div>
              )}
              {w.modelDrops !== false && (
                <div className={`${w.pareto !== false ? 'lg:col-span-4' : ''} min-h-[360px]`}>
                  <ModelDropsWidget epoch={epoch} openrouter={openrouter} />
                </div>
              )}
            </div>
          )}

          {/* Row 4: Zero-Click News Feed */}
          {w.news !== false && (
            <NewsFeedWidget
              articles={news}
              bookmarkedIds={data?.bookmarkedIds || []}
              dismissedIds={data?.dismissedIds || []}
              onBookmark={handleBookmark}
              onDismiss={handleDismiss}
            />
          )}

          {!anyVisible && (
            <div className="mc-card rounded-2xl p-12 text-center">
              <p className="text-[14px] text-slate-300">All in-app widgets are hidden.</p>
              <button
                onClick={() => setDrawerOpen(true)}
                className="mt-3 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-4 py-1.5 text-[12px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                Open Widgets Drawer
              </button>
            </div>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-2 pb-2 pt-1 font-mono text-[10px] text-slate-500">
            <span>SignalDeck &middot; Local Antigravity CLI Engine &middot; Zero-Click Intelligence</span>
            <span>
              Sources: LMArena &middot; SWE-bench &middot; OpenRouter &middot; Epoch AI &middot; HN &middot; TechCrunch &middot; The Verge &middot; Ars &middot; Simon Willison
            </span>
          </footer>
        </div>
      </main>

      <WidgetDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        config={config}
        onToggleInApp={handleToggleInApp}
        onToggleFloating={handleToggleFloating}
        onUpdateConfig={handleUpdateConfig}
      />
    </div>
  );
}
