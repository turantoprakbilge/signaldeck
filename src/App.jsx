import React, { useEffect, useState, useCallback } from 'react';
import TitleBar from './components/TitleBar';
import SignalTicker from './components/SignalTicker';
import ArtificialAnalysisDeck from './components/ArtificialAnalysisDeck';
import MarketsTapeWidget from './components/MarketsTapeWidget';
import BriefingWidget from './components/BriefingWidget';
import LMArenaWidget from './components/LMArenaWidget';
import NewsFeedWidget from './components/NewsFeedWidget';
import ModelDropsWidget from './components/ModelDropsWidget';
import WidgetDrawer from './components/WidgetDrawer';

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
    benchmarks: { enabled: true, opacity: 0.96 },
    news: { enabled: true, opacity: 0.96 },
    markets: { enabled: false, opacity: 0.96 }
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
    const theme = config?.theme === 'carbon' ? 'carbon' : 'broadsheet';
    document.documentElement.setAttribute('data-theme', theme);
  }, [config?.theme]);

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

  const handlePingMarkets = useCallback(async () => {
    const updated = await window.signalDeck?.refreshMarkets?.();
    if (updated) {
      setData((prev) => (prev ? { ...prev, markets: updated } : prev));
    }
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

  const handleToggleTheme = useCallback(() => {
    const nextTheme = config?.theme === 'carbon' ? 'broadsheet' : 'carbon';
    handleUpdateConfig({ theme: nextTheme });
  }, [config?.theme, handleUpdateConfig]);

  const handleBookmark = useCallback(async (id) => {
    const ids = await window.signalDeck?.toggleBookmark(id);
    if (ids) setData((prev) => (prev ? { ...prev, bookmarkedIds: ids } : prev));
  }, []);

  const handleDismiss = useCallback(async (id, dismissed) => {
    const ids = await window.signalDeck?.toggleDismiss(id, dismissed);
    if (ids) setData((prev) => (prev ? { ...prev, dismissedIds: ids } : prev));
  }, []);

  const w = config?.widgets || DEFAULT_CONFIG.widgets;
  const aa = data?.benchmarks?.artificialAnalysis;
  const lmarena = data?.benchmarks?.lmarena;
  const markets = data?.markets;
  const openrouter = data?.benchmarks?.openrouter;
  const epoch = data?.benchmarks?.epoch;
  const news = data?.news || [];

  const showLeftWing =
    w.artificialAnalysis !== false || w.markets !== false || w.lmarena !== false || w.modelDrops !== false;
  const showRightWing = w.briefing !== false || w.news !== false;
  const anyVisible = showLeftWing || showRightWing;

  return (
    <div className="sd-canvas flex h-screen w-screen flex-col overflow-hidden">
      <TitleBar
        status={status}
        config={config}
        lastUpdated={data?.lastUpdated}
        nowMs={nowMs}
        onRefresh={() => handleRefresh()}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        drawerOpen={drawerOpen}
        onToggleFloating={handleToggleFloating}
        onToggleTheme={handleToggleTheme}
      />

      <SignalTicker aa={aa} lmarena={lmarena} markets={markets} news={news} />

      {/* Main Asymmetric Broadsheet × Instrument Workspace */}
      <main className="flex-1 overflow-y-auto px-4 py-4 lg:px-5">
        <div className="mx-auto max-w-[1680px]">
          {/* Active Sync Strip */}
          {status?.isRefreshing && (
            <div className="mb-4 flex items-center justify-between border border-[#151412] bg-[#FF4D1C] px-3.5 py-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#FAF7F0]">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 animate-led-blink rounded-full bg-[#FAF7F0]" />
                <span>{status.message || 'Synchronizing intelligence feeds...'}</span>
              </div>
              <span className="opacity-85">{status.phase}</span>
            </div>
          )}

          {anyVisible ? (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              {/* LEFT WING: Recessed Hardware Benchmark Desk */}
              {showLeftWing && (
                <div
                  className={`${
                    showRightWing ? 'xl:col-span-7' : 'xl:col-span-12'
                  } space-y-4`}
                >
                  {w.artificialAnalysis !== false && <ArtificialAnalysisDeck data={aa} />}

                  {w.markets !== false && (
                    <MarketsTapeWidget data={markets} onPingMarkets={handlePingMarkets} />
                  )}

                  {(w.lmarena !== false || w.modelDrops !== false) && (
                    <div
                      className={`grid gap-4 ${
                        w.lmarena !== false && w.modelDrops !== false
                          ? 'md:grid-cols-2'
                          : 'grid-cols-1'
                      }`}
                    >
                      {w.lmarena !== false && <LMArenaWidget data={lmarena} />}
                      {w.modelDrops !== false && (
                        <ModelDropsWidget epoch={epoch} openrouter={openrouter} />
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* RIGHT WING: Antigravity Intelligence Broadsheet */}
              {showRightWing && (
                <div
                  className={`${
                    showLeftWing
                      ? 'xl:col-span-5 xl:border-l xl:pl-5'
                      : 'xl:col-span-12'
                  } space-y-5`}
                  style={showLeftWing ? { borderColor: 'var(--sd-rule)' } : undefined}
                >
                  {w.briefing !== false && (
                    <BriefingWidget
                      brief={data?.hourlyBrief}
                      stats={data?.stats}
                      isRefreshing={status?.isRefreshing}
                      onForceBrief={() => handleRefresh({ forceBrief: true })}
                    />
                  )}

                  {w.news !== false && (
                    <NewsFeedWidget
                      articles={news}
                      bookmarkedIds={data?.bookmarkedIds || []}
                      dismissedIds={data?.dismissedIds || []}
                      onBookmark={handleBookmark}
                      onDismiss={handleDismiss}
                    />
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              className="border py-16 text-center"
              style={{ borderColor: 'var(--sd-rule)', backgroundColor: 'var(--sd-surface)' }}
            >
              <div className="font-serif text-[22px] font-bold">All modules switched off</div>
              <p className="mt-1 font-mono text-[11px]" style={{ color: 'var(--sd-ink-muted)' }}>
                Open the DECK drawer to turn widgets back on.
              </p>
              <button
                onClick={() => setDrawerOpen(true)}
                className="keycap-orange mt-4 px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em]"
              >
                OPEN DECK
              </button>
            </div>
          )}
        </div>
      </main>

      <WidgetDrawer
        open={drawerOpen}
        config={config}
        onClose={() => setDrawerOpen(false)}
        onToggleInApp={handleToggleInApp}
        onToggleFloating={handleToggleFloating}
        onUpdateConfig={handleUpdateConfig}
      />
    </div>
  );
}
