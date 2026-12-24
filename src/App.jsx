import React, { Suspense, lazy, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { LayoutGrid, Cpu, TrendingUp, Newspaper, Tv } from 'lucide-react';
import TitleBar from './components/TitleBar';
import SignalTicker from './components/SignalTicker';
import SignalPulseRail from './components/SignalPulseRail';
import PlayerDock from './components/PlayerDock';
import { sameMediaMeta } from './components/player/mediaHelpers';
import ArtificialAnalysisDeck from './components/ArtificialAnalysisDeck';
import MarketsTapeWidget from './components/MarketsTapeWidget';
import BriefingWidget from './components/BriefingWidget';
import LMArenaWidget from './components/LMArenaWidget';
import NewsFeedWidget from './components/NewsFeedWidget';
import ModelDropsWidget from './components/ModelDropsWidget';

const YouTubeRadarPanel = lazy(() => import('./components/YouTubeRadarPanel'));
const WidgetDrawer = lazy(() => import('./components/WidgetDrawer'));
const AiAssistantDrawer = lazy(() => import('./components/AiAssistantDrawer'));

function deepEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqual(a[k], b[k])) return false;
  }
  return true;
}

const DEFAULT_CONFIG = {
  theme: 'broadsheet',
  aiModel: 'gemini-helium-low',
  workspaceView: 'cockpit',
  refreshIntervalMinutes: 60,
  autoRefreshEnabled: true,
  notificationsEnabled: true,
  alwaysOnTop: false,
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
    lastSpotifyEmbed: '',
    lastYtMusicId: 'rFZHOHl-L8A',
    lastYtMusicUrl: 'https://music.youtube.com/',
    lastYoutubeUrl: 'https://www.youtube.com/',
    showTicker: true,
    savedSpotify: [],
    savedYtMusic: [],
    customYoutubeChannels: []
  },
  floatingWidgets: {
    benchmarks: { enabled: false, opacity: 0.96 },
    news: { enabled: false, opacity: 0.96 },
    markets: { enabled: false, opacity: 0.96 },
    media: { enabled: false, opacity: 0.96 }
  }
};

const WORKSPACE_TABS = [
  { id: 'cockpit', label: 'Cockpit', shortLabel: 'Cockpit', icon: LayoutGrid },
  { id: 'benchmarks', label: 'Benchmarks', shortLabel: 'Bench', icon: Cpu },
  { id: 'markets', label: 'Markets', shortLabel: 'Markets', icon: TrendingUp },
  { id: 'news', label: 'News Desk', shortLabel: 'News', icon: Newspaper },
  { id: 'radar', label: 'TV Radar', shortLabel: 'Radar', icon: Tv }
];

export default function App() {
  const [data, setData] = useState(null);
  const [config, setConfig] = useState(() => ({
    ...DEFAULT_CONFIG,
    media: {
      ...DEFAULT_CONFIG.media,
      collapsed: typeof window !== 'undefined' && window.innerWidth <= 900 ? true : DEFAULT_CONFIG.media.collapsed
    }
  }));
  const [status, setStatus] = useState({ phase: 'idle', isRefreshing: false, message: 'Ready', nextRefreshAt: null });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [pendingAiPrompt, setPendingAiPrompt] = useState(null);
  const [pendingYoutubeUrl, setPendingYoutubeUrl] = useState(null);
  const [aiModelsInfo, setAiModelsInfo] = useState({
    defaultModel: 'gemini-helium-low',
    models: [
      { id: 'gemini-helium-low', label: 'Gemini Helium (Low)' },
      { id: 'gemini-helium-medium', label: 'Gemini Helium (Medium)' },
      { id: 'gemini-api:gemini-4-helium-medium', label: 'Gemini Helium (Medium) · API Backup' }
    ]
  });
  const [mediaMeta, setMediaMeta] = useState(null);
  const [mediaPresets, setMediaPresets] = useState({ spotifyPresets: [], ytMusicStations: [], youtubeChannels: [] });
  const [mediaFeeds, setMediaFeeds] = useState({ videos: [], fetchedAt: null });

  // Zero-re-render splitter drag refs
  const splitRef = useRef(null);
  const dockWrapRef = useRef(null);
  const splitterRef = useRef(null);
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAiOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const nextOn = !configRef.current?.floatingWidgets?.media?.enabled;
        window.signalDeck?.toggleWidget('floating', 'media', nextOn).then((c) => c && setConfig(c));
      } else if (e.key === 'Escape') {
        if (document.querySelector('dialog[open]')) return;
        setAiOpen(false);
        setDrawerOpen(false);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable) return;
        const target = WORKSPACE_TABS[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          window.signalDeck?.updateConfig({ workspaceView: target.id }).then((next) => {
            if (next) setConfig((prev) => (deepEqual(prev, next) ? prev : next));
          });
          setConfig((prev) => ({ ...prev, workspaceView: target.id }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const theme = config?.theme === 'carbon' ? 'carbon' : 'broadsheet';
    document.documentElement.setAttribute('data-theme', theme);
  }, [config?.theme]);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;

    const applyMediaMeta = (state) => {
      const s = state?.activeSession || null;
      const nextMeta = s
        ? {
            id: s.id,
            title: s.title,
            artist: s.artist,
            album: s.album,
            isPlaying: Boolean(s.isPlaying),
            platformShort: s.platformShort,
            platformLabel: s.platformLabel,
            platformColor: s.platformColor
          }
        : null;
      setMediaMeta((prev) => (sameMediaMeta(prev, nextMeta) ? prev : nextMeta));
    };

    Promise.all([api.getData(), api.getConfig(), api.getSchedulerStatus()]).then(([d, c, s]) => {
      if (d) setData(d);
      if (c) setConfig(c);
      if (s) setStatus(s);
    });
    api.getAiModels?.().then((info) => {
      if (info && Array.isArray(info.models)) setAiModelsInfo(info);
    }).catch(() => {});
    api.getMediaState?.().then((s) => s && applyMediaMeta(s)).catch(() => {});
    api.getMediaPresets?.().then((p) => p && setMediaPresets(p)).catch(() => {});
    api.getYouTubeFeeds?.().then((f) => {
      if (f && Array.isArray(f.videos) && f.videos.length > 0) {
        setMediaFeeds(f);
      } else {
        api.refreshYouTubeFeeds?.().then((fresh) => fresh && setMediaFeeds(fresh)).catch(() => {});
      }
    }).catch(() => {});

    const unsubs = [
      api.onDataUpdated((next) => setData(next)),
      api.onMarketsUpdated?.((markets) =>
        setData((prev) => (prev ? { ...prev, markets } : prev))
      ),
      api.onConfigUpdated((next) => {
        setConfig((prev) => (deepEqual(prev, next) ? prev : next));
      }),
      api.onRefreshProgress((next) => setStatus(next)),
      api.onBookmarksUpdated((ids) =>
        setData((prev) => (prev ? { ...prev, bookmarkedIds: ids } : prev))
      ),
      api.onDismissedUpdated((ids) =>
        setData((prev) => (prev ? { ...prev, dismissedIds: ids } : prev))
      ),
      api.onMediaUpdated?.((next) => next && applyMediaMeta(next)),
      api.onMediaFeedsUpdated?.((next) => next && setMediaFeeds(next))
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
    // Optimistically apply layout patches for zero-latency feel!
    setConfig((prev) => ({
      ...prev,
      ...patch,
      media: patch?.media ? { ...(prev.media || {}), ...patch.media } : prev.media
    }));
    const next = await window.signalDeck?.updateConfig(patch);
    if (next) {
      setConfig((prev) => (deepEqual(prev, next) ? prev : next));
    }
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

  const handleClearDismissed = useCallback(async () => {
    const ids = await window.signalDeck?.clearDismissed?.();
    if (ids) setData((prev) => (prev ? { ...prev, dismissedIds: ids } : prev));
  }, []);

  // Drag splitter pointer handlers — direct DOM width mutation via rAF (zero React re-renders!)
  const dockSide = config?.media?.dockSide === 'left' ? 'left' : 'right';
  const dockCollapsed = Boolean(config?.media?.collapsed);
  const dockExpanded = Boolean(config?.media?.expanded);
  const savedDockWidth = Math.max(380, Math.min(900, Number(config?.media?.dockWidth) || 468));

  const startResize = useCallback(
    (e) => {
      if (dockCollapsed) return;
      e.preventDefault();
      const container = splitRef.current;
      const dockEl = dockWrapRef.current;
      const splitterEl = splitterRef.current;
      if (!container || !dockEl) return;

      const rect = container.getBoundingClientRect();
      const maxW = Math.max(480, Math.floor(rect.width * 0.68));
      let rafId = null;
      let latestW = savedDockWidth;

      document.documentElement.classList.add('sd-resizing');
      splitterEl?.classList.add('sd-splitter-active');
      const shield = dockEl.querySelector('.sd-dock-shield');
      if (shield) shield.style.display = 'block';

      const applyW = () => {
        rafId = null;
        dockEl.style.width = `${latestW}px`;
      };

      const onMove = (ev) => {
        const rawW = dockSide === 'right' ? rect.right - ev.clientX : ev.clientX - rect.left;
        latestW = Math.max(380, Math.min(maxW, Math.round(rawW)));
        if (rafId === null) rafId = requestAnimationFrame(applyW);
      };

      const onUp = (ev) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        document.documentElement.classList.remove('sd-resizing');
        splitterEl?.classList.remove('sd-splitter-active');
        if (shield) shield.style.display = '';
        const rawW = dockSide === 'right' ? rect.right - ev.clientX : ev.clientX - rect.left;
        const finalW = Math.max(380, Math.min(maxW, Math.round(rawW)));
        dockEl.style.width = `${finalW}px`;
        handleUpdateConfig({ media: { dockWidth: finalW, expanded: false } });
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [dockCollapsed, dockSide, savedDockWidth, handleUpdateConfig]
  );

  // Ask AGY handlers
  const handleAskAboutModel = useCallback((m) => {
    setAiOpen(true);
    setPendingAiPrompt(
      `Analyze ${m.shortName} (${m.creator}, IQ ${m.intelligenceIndex}, ${m.outputSpeed ?? 'n/a'} t/s, $${m.blendedPrice ?? 'n/a'}/1M) compared to the other Top 10 Artificial Analysis models on screen.`
    );
  }, []);
  const handleAskAboutArticle = useCallback((a) => {
    setAiOpen(true);
    setPendingAiPrompt(
      `Deep-dive on the story "${a.title}" (${a.source}): summarize key implications and whether it affects any AI labs or stocks on my screen.`
    );
  }, []);
  const handleAskAboutBrief = useCallback((brief) => {
    setAiOpen(true);
    setPendingAiPrompt(
      `Expand on today's hourly editorial brief ("${brief?.headline || 'Current Dispatch'}"): connect top stories with Artificial Analysis Top 10, LMArena Elo, and today's market moves.`
    );
  }, []);
  const handleAskAboutAsset = useCallback((asset, kind) => {
    setAiOpen(true);
    if (!asset) {
      setPendingAiPrompt('Analyze how my entire Markets tape is moving right now and highlight outliers or AI-news catalysts on screen.');
      return;
    }
    const chg = kind === 'crypto' ? asset.change24h : asset.change1d;
    setPendingAiPrompt(`Analyze ${asset.symbol} (${asset.name}) at ${asset.currency === 'EUR' ? '€' : '$'}${asset.price} (${chg ?? 'n/a'}% move) vs the rest of my Markets tape.`);
  }, []);
  const handleAskAboutArenaModel = useCallback((m) => {
    setAiOpen(true);
    setPendingAiPrompt(`Compare Arena.ai (${m.boardLabel || 'Style Ctrl'}, ${m.snapshotDate || 'latest'}) #${m.rank} "${m.model}" (${m.orgLabel}, ${m.rating.toFixed(1)} Elo) against the Artificial Analysis Top 10 on screen.`);
  }, []);
  const handleAskAboutDrop = useCallback((drop, source) => {
    setAiOpen(true);
    setPendingAiPrompt(`What should I know about the recent ${source} release "${drop.model || drop.name}" (${drop.orgLabel || drop.provider})?`);
  }, []);
  const handleAskAboutMedia = useCallback((prompt) => {
    setAiOpen(true);
    setPendingAiPrompt(prompt);
  }, []);
  const handleRefreshMediaFeeds = useCallback(async () => {
    const fresh = await window.signalDeck?.refreshYouTubeFeeds?.();
    if (fresh) setMediaFeeds(fresh);
  }, []);

  const handleToggleDrawer = useCallback(() => setDrawerOpen((v) => !v), []);
  const handleCloseDrawer = useCallback(() => setDrawerOpen(false), []);
  const handleToggleAi = useCallback(() => setAiOpen((v) => !v), []);
  const handleCloseAi = useCallback(() => setAiOpen(false), []);
  const handleClearPendingAiPrompt = useCallback(() => setPendingAiPrompt(null), []);
  const handleClearPendingYoutubeUrl = useCallback(() => setPendingYoutubeUrl(null), []);
  const handleChangeAiModel = useCallback((aiModel) => handleUpdateConfig({ aiModel }), [handleUpdateConfig]);
  const handleFlipDock = useCallback(
    () => handleUpdateConfig({ media: { dockSide: dockSide === 'right' ? 'left' : 'right' } }),
    [dockSide, handleUpdateConfig]
  );
  const handleToggleDockCollapsed = useCallback(
    () => handleUpdateConfig({ media: { collapsed: !dockCollapsed } }),
    [dockCollapsed, handleUpdateConfig]
  );
  const handleForceBrief = useCallback(() => handleRefresh({ forceBrief: true }), [handleRefresh]);
  const handleRefreshDefault = useCallback(() => handleRefresh(), [handleRefresh]);
  const handlePlayVideoInDock = useCallback((url) => setPendingYoutubeUrl(url), []);
  const handleSynthesizeDesk = useCallback(() => {
    const topModel = data?.benchmarks?.artificialAnalysis?.top10Intelligence?.[0];
    const assets = [...(data?.markets?.crypto || []), ...(data?.markets?.stocks || [])];
    const topMover = assets.sort((a, b) => Math.abs(b.change24h || b.changePct || 0) - Math.abs(a.change24h || a.changePct || 0))[0];
    const topNews = data?.news?.[0];
    const prompt = [
      'Give me a sharp 4-bullet executive synthesis of my live SignalDeck desk right now:',
      topModel ? `- #1 AI Model: ${topModel.name || topModel.model} (score ${topModel.intelligenceIndex ?? topModel.score ?? 'n/a'})` : '',
      topMover ? `- Biggest Market Mover: ${topMover.symbol || topMover.name} (${topMover.change24h ?? topMover.changePct ?? 0}%)` : '',
      topNews ? `- Lead Headline: ${topNews.title}` : '',
      'End with 1 actionable takeaway for an AI engineer.'
    ].filter(Boolean).join('\n');
    setPendingAiPrompt(prompt);
    setAiOpen(true);
  }, [data]);

  const w = config?.widgets || DEFAULT_CONFIG.widgets;
  const view = config?.workspaceView || 'cockpit';
  const showDock = w.media !== false;

  const aa = data?.benchmarks?.artificialAnalysis;
  const lmarena = data?.benchmarks?.lmarena;
  const markets = data?.markets;
  const openrouter = data?.benchmarks?.openrouter;
  const epoch = data?.benchmarks?.epoch;
  const news = data?.news || [];

  const screenContext = useMemo(
    () => ({
      theme: config?.theme || 'broadsheet',
      workspaceView: view,
      dockSide,
      visibleModules: Object.entries(w)
        .filter(([, v]) => v !== false)
        .map(([k]) => k),
      nowPlaying: mediaMeta
        ? {
            platformLabel: mediaMeta.platformLabel,
            title: mediaMeta.title,
            artist: mediaMeta.artist,
            album: mediaMeta.album,
            isPlaying: mediaMeta.isPlaying
          }
        : null
    }),
    [config?.theme, view, dockSide, w, mediaMeta]
  );

  const dataCounts = useMemo(
    () => ({
      aa: aa?.top10Intelligence?.length || 0,
      news: news.length,
      markets: (markets?.crypto?.length || 0) + (markets?.stocks?.length || 0)
    }),
    [aa?.top10Intelligence?.length, news.length, markets?.crypto?.length, markets?.stocks?.length]
  );

  const showBenchCol = w.artificialAnalysis !== false || w.markets !== false || w.lmarena !== false || w.modelDrops !== false;
  const showNewsCol = w.briefing !== false || w.news !== false;

  const dockStyleWidth = dockCollapsed
    ? 56
    : dockExpanded
    ? '56%'
    : `${savedDockWidth}px`;

  return (
    <div className="sd-canvas flex h-full w-full max-w-full flex-col overflow-hidden">
      <TitleBar
        status={status}
        config={config}
        lastUpdated={data?.lastUpdated}
        mediaPlaying={Boolean(mediaMeta?.isPlaying)}
        mediaAccent={mediaMeta?.platformColor || '#1DB954'}
        onRefresh={handleRefreshDefault}
        onToggleDrawer={handleToggleDrawer}
        drawerOpen={drawerOpen}
        onToggleFloating={handleToggleFloating}
        onToggleTheme={handleToggleTheme}
        onToggleAi={handleToggleAi}
        aiOpen={aiOpen}
        onFlipDock={handleFlipDock}
        onToggleDockCollapsed={handleToggleDockCollapsed}
      />

      <SignalTicker aa={aa} lmarena={lmarena} markets={markets} news={news} mediaMeta={mediaMeta} />

      {/* FULL-DISPLAY SPLIT WORKSPACE (ZERO max-width centering gutters!) */}
      <div
        ref={splitRef}
        className={`flex min-h-0 w-full flex-1 overflow-hidden ${dockSide === 'left' ? 'flex-row-reverse' : 'flex-row'}`}
      >
        {/* === PRIMARY INTELLIGENCE WORKSPACE === */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Sleek View Navigation Rail */}
          <div
            className="sd-nav-rail flex shrink-0 flex-col gap-1.5 border-b px-2 py-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:px-3.5"
            style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}
          >
            <div className="grid w-full grid-cols-5 gap-1 sm:flex sm:w-auto sm:items-center sm:gap-1">
              {WORKSPACE_TABS.map((t) => {
                const Icon = t.icon;
                const active = view === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleUpdateConfig({ workspaceView: t.id })}
                    className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1.5 font-mono text-[8px] font-bold uppercase tracking-[0.06em] transition sm:flex-row sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[9.5px] sm:tracking-[0.1em] ${
                      active
                        ? 'border border-[#151412] bg-[#FF4D1C] text-[#FAF7F0] shadow-[0_2px_0_rgba(21,20,18,0.55)]'
                        : 'border border-transparent opacity-65 hover:border-[var(--sd-rule-soft)] hover:opacity-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                    <span className="max-w-full truncate sm:hidden">{t.shortLabel}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {status?.isRefreshing ? (
              <div className="flex items-center justify-center gap-2 border border-[#151412] bg-[#FF4D1C] px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#FAF7F0] sm:text-[9.5px]">
                <span className="h-1.5 w-1.5 shrink-0 animate-led-blink rounded-full bg-[#FAF7F0]" />
                <span className="truncate">{status.message || 'Syncing...'}</span>
              </div>
            ) : (
              <SignalPulseRail
                mediaMeta={mediaMeta}
                modelCount={aa?.top10Intelligence?.length || 0}
                assetCount={(markets?.crypto?.length || 0) + (markets?.stocks?.length || 0)}
                newsCount={news.length}
                videoCount={(mediaFeeds?.videos || []).length}
                onSynthesize={handleSynthesizeDesk}
                onToggleMedia={handleToggleDockCollapsed}
              />
            )}
          </div>

          {/* Independently Scrollable Full-Width Workspace Body */}
          <main className="sd-main-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2.5 py-2.5 sm:px-3.5 sm:py-3">
            <div key={view} className="sd-view-stage">
            {view === 'cockpit' && (
              <div className={`grid w-full grid-cols-1 gap-4 ${showBenchCol && showNewsCol ? '2xl:grid-cols-12' : ''}`}>
                {showBenchCol && (
                  <div className={`${showNewsCol ? '2xl:col-span-7' : ''} min-w-0 space-y-4`}>
                    {w.artificialAnalysis !== false && (
                      <ArtificialAnalysisDeck data={aa} onAskAboutModel={handleAskAboutModel} />
                    )}
                    {w.markets !== false && (
                      <MarketsTapeWidget data={markets} onPingMarkets={handlePingMarkets} onAskAboutAsset={handleAskAboutAsset} />
                    )}
                    {(w.lmarena !== false || w.modelDrops !== false) && (
                      <div className={`grid gap-4 ${w.lmarena !== false && w.modelDrops !== false ? 'xl:grid-cols-2' : 'grid-cols-1'}`}>
                        {w.lmarena !== false && (
                          <LMArenaWidget data={lmarena} onAskAboutArenaModel={handleAskAboutArenaModel} />
                        )}
                        {w.modelDrops !== false && (
                          <ModelDropsWidget epoch={epoch} openrouter={openrouter} onAskAboutDrop={handleAskAboutDrop} />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {showNewsCol && (
                  <div
                    className={`${showBenchCol ? '2xl:col-span-5 2xl:border-l 2xl:pl-4' : ''} min-w-0 space-y-4`}
                    style={showBenchCol ? { borderColor: 'var(--sd-rule)' } : undefined}
                  >
                    {w.briefing !== false && (
                      <BriefingWidget
                        brief={data?.hourlyBrief}
                        stats={data?.stats}
                        isRefreshing={status?.isRefreshing}
                        refreshStatus={status}
                        onForceBrief={handleForceBrief}
                        onAskAboutBrief={handleAskAboutBrief}
                      />
                    )}
                    {w.news !== false && (
                      <NewsFeedWidget
                        articles={news}
                        bookmarkedIds={data?.bookmarkedIds || []}
                        dismissedIds={data?.dismissedIds || []}
                        onBookmark={handleBookmark}
                        onDismiss={handleDismiss}
                        onClearDismissed={handleClearDismissed}
                        onAskAboutArticle={handleAskAboutArticle}
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {view === 'benchmarks' && (
              <div className="w-full space-y-4">
                <ArtificialAnalysisDeck data={aa} onAskAboutModel={handleAskAboutModel} />
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <LMArenaWidget data={lmarena} onAskAboutArenaModel={handleAskAboutArenaModel} />
                  <ModelDropsWidget epoch={epoch} openrouter={openrouter} onAskAboutDrop={handleAskAboutDrop} />
                </div>
              </div>
            )}

            {view === 'markets' && (
              <div className="w-full space-y-4">
                <MarketsTapeWidget data={markets} onPingMarkets={handlePingMarkets} onAskAboutAsset={handleAskAboutAsset} />
              </div>
            )}

            {view === 'news' && (
              <div className="grid w-full grid-cols-1 gap-4 xl:grid-cols-12">
                <div className="xl:col-span-4">
                  <BriefingWidget
                    brief={data?.hourlyBrief}
                    stats={data?.stats}
                    isRefreshing={status?.isRefreshing}
                    refreshStatus={status}
                    onForceBrief={handleForceBrief}
                    onAskAboutBrief={handleAskAboutBrief}
                  />
                </div>
                <div className="xl:col-span-8">
                  <NewsFeedWidget
                    articles={news}
                    bookmarkedIds={data?.bookmarkedIds || []}
                    dismissedIds={data?.dismissedIds || []}
                    onBookmark={handleBookmark}
                    onDismiss={handleDismiss}
                    onClearDismissed={handleClearDismissed}
                    onAskAboutArticle={handleAskAboutArticle}
                  />
                </div>
              </div>
            )}

            {view === 'radar' && (
              <Suspense fallback={<div className="hw-deck p-6 font-mono text-[10px] text-[#8E897E]">Loading TV Radar...</div>}>
                <YouTubeRadarPanel
                  config={config}
                  presets={mediaPresets}
                  feeds={mediaFeeds}
                  onUpdateConfig={handleUpdateConfig}
                  onRefreshFeeds={handleRefreshMediaFeeds}
                  onPlayVideoInDock={handlePlayVideoInDock}
                  onAskAboutMedia={handleAskAboutMedia}
                />
              </Suspense>
            )}
            </div>
          </main>
        </section>

        {/* === DRAGGABLE RESIZE SPLITTER === */}
        {showDock && !dockCollapsed && (
          <div
            ref={splitterRef}
            onPointerDown={startResize}
            className="sd-splitter"
            title="Drag to resize player dock"
          />
        )}

        {/* === DOCKED FULL-HEIGHT LIVE MEDIA STUDIO (LEFT or RIGHT!) === */}
        {showDock && (
          <div
            ref={dockWrapRef}
            data-collapsed={dockCollapsed ? 'true' : 'false'}
            className="sd-dock-wrap flex h-full shrink-0 flex-col overflow-hidden"
            style={{ width: dockStyleWidth }}
          >
            {!dockCollapsed && (
              <div className="hidden max-[900px]:flex shrink-0 items-center justify-between border-b px-3 py-2" style={{ borderColor: 'var(--sd-rule)', backgroundColor: 'var(--sd-surface)' }}>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em]">TP-1 Media Studio</span>
                <button
                  type="button"
                  onClick={handleToggleDockCollapsed}
                  className="keycap-btn px-2.5 py-1 font-mono text-[10px] font-bold uppercase"
                >
                  Close
                </button>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-hidden">
              <PlayerDock
                mediaCfg={config?.media}
                presets={mediaPresets}
                onUpdateConfig={handleUpdateConfig}
                onAskAboutMedia={handleAskAboutMedia}
                pendingYoutubeUrl={pendingYoutubeUrl}
                onClearPendingYoutubeUrl={handleClearPendingYoutubeUrl}
                mediaFeeds={mediaFeeds}
                onRefreshFeeds={handleRefreshMediaFeeds}
                newsCount={news.length}
              />
            </div>
          </div>
        )}
      </div>

      {drawerOpen && (
        <Suspense fallback={null}>
          <WidgetDrawer
            open={drawerOpen}
            config={config}
            onClose={handleCloseDrawer}
            onToggleInApp={handleToggleInApp}
            onToggleFloating={handleToggleFloating}
            onUpdateConfig={handleUpdateConfig}
            aiModelsInfo={aiModelsInfo}
          />
        </Suspense>
      )}

      {aiOpen && (
        <Suspense fallback={null}>
          <AiAssistantDrawer
            open={aiOpen}
            onClose={handleCloseAi}
            pendingPrompt={pendingAiPrompt}
            onClearPendingPrompt={handleClearPendingAiPrompt}
            selectedModel={config?.aiModel || ''}
            onChangeModel={handleChangeAiModel}
            aiModelsInfo={aiModelsInfo}
            screenContext={screenContext}
            dataCounts={dataCounts}
          />
        </Suspense>
      )}
    </div>
  );
}
