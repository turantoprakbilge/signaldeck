import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  SlidersHorizontal,
  Minus,
  Square,
  X,
  Pin,
  Sun,
  Moon,
  MessageSquare,
  PanelLeft,
  PanelRight
} from 'lucide-react';
import { formatCountdown } from '../lib/format';

/**
 * Isolated 1-second clock & refresh countdown so the rest of SignalDeck never re-renders every second.
 */
const CountdownReadout = React.memo(function CountdownReadout({ status, refreshIntervalMinutes, autoRefreshEnabled }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let timer = null;
    const start = () => {
      if (timer || document.hidden) return;
      setNowMs(Date.now());
      timer = setInterval(() => setNowMs(Date.now()), 1000);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const isRefreshing = Boolean(status?.isRefreshing);
  const intervalMs = Math.max(5, refreshIntervalMinutes || 60) * 60 * 1000;
  const remainingMs = status?.nextRefreshAt ? Math.max(0, Date.parse(status.nextRefreshAt) - nowMs) : 0;
  const pct = status?.nextRefreshAt ? Math.max(0, Math.min(1, 1 - remainingMs / intervalMs)) : 0;
  const r = 11;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct);

  return (
    <div
      className="flex shrink-0 items-center gap-1.5 border px-2 py-0.5 md:gap-2 md:px-2.5 md:py-1"
      style={{
        borderColor: 'var(--sd-rule-soft)',
        backgroundColor: 'var(--sd-bg)'
      }}
      title={status?.message || 'Next hourly refresh'}
    >
      <svg viewBox="0 0 28 28" className="h-5 w-5 shrink-0 -rotate-90 md:h-[26px] md:w-[26px]">
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke="var(--sd-rule-soft)"
          strokeWidth="2.5"
          strokeDasharray="2 2"
        />
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke="#FF4D1C"
          strokeWidth="2.5"
          strokeDasharray={circ}
          strokeDashoffset={isRefreshing ? circ * 0.25 : dashOffset}
          strokeLinecap="butt"
          className={isRefreshing ? 'animate-spin origin-center' : undefined}
        />
      </svg>
      <div className="leading-tight">
        <div className="font-mono text-[10.5px] font-semibold tabular-nums md:text-[11px]">
          {isRefreshing ? 'SYNC' : autoRefreshEnabled ? formatCountdown(status?.nextRefreshAt, nowMs) : 'PAUSED'}
        </div>
        <div
          className="max-w-[96px] truncate font-mono text-[8px] uppercase tracking-[0.08em] md:max-w-[130px] md:text-[8.5px] md:tracking-[0.1em]"
          style={{ color: 'var(--sd-ink-muted)' }}
        >
          {isRefreshing ? (status?.phase || 'updating') : `AUTO ${refreshIntervalMinutes || 60}M`}
        </div>
      </div>
    </div>
  );
});

const EditionDateBadge = React.memo(function EditionDateBadge({ lastUpdated }) {
  const editionDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  }).toUpperCase();

  return (
    <div
      className="mt-0.5 flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.16em]"
      style={{ color: 'var(--sd-ink-muted)' }}
    >
      <span className="h-1.5 w-1.5 animate-led-blink rounded-full bg-[#FF4D1C]" />
      <span>{editionDate}</span>
      <span className="opacity-40">/</span>
      <span>
        {lastUpdated ? `ED. ${new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'LIVE'}
      </span>
    </div>
  );
});

const TitleBar = React.memo(function TitleBar({
  status,
  config,
  lastUpdated,
  mediaPlaying,
  mediaAccent = '#1DB954',
  onRefresh,
  onToggleDrawer,
  drawerOpen,
  onToggleFloating,
  onToggleTheme,
  onToggleAi,
  aiOpen,
  onFlipDock,
  onToggleDockCollapsed
}) {
  const isRefreshing = Boolean(status?.isRefreshing);
  const benchOn = Boolean(config?.floatingWidgets?.benchmarks?.enabled);
  const newsOn = Boolean(config?.floatingWidgets?.news?.enabled);
  const mktsOn = Boolean(config?.floatingWidgets?.markets?.enabled);
  const mediaOn = Boolean(config?.floatingWidgets?.media?.enabled);
  const dockSide = config?.media?.dockSide === 'left' ? 'left' : 'right';
  const dockOpen = config?.widgets?.media !== false && !config?.media?.collapsed;
  const isCarbon = config?.theme === 'carbon';
  const pinned = Boolean(config?.alwaysOnTop);

  const control = (action) => window.signalDeck?.windowControl?.(action);

  return (
    <header
      onDoubleClick={(e) => {
        if (!e.target.closest('button')) control('maximize');
      }}
      className="drag-region rule-double-b flex w-full max-w-full shrink-0 select-none flex-col gap-1.5 overflow-hidden px-2.5 py-2 md:h-[50px] md:flex-row md:items-center md:justify-between md:gap-2 md:px-3.5 md:py-0"
      style={{ backgroundColor: 'var(--sd-surface)' }}
    >
      {/* Row 1 on Mobile / Left Masthead on Desktop */}
      <div className="flex w-full min-w-0 items-center justify-between gap-2 md:w-auto">
        <div className="flex min-w-0 items-center gap-2 md:gap-2.5">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#151412] bg-[#FF4D1C] text-[#FAF7F0] shadow-[2px_2px_0_rgba(21,20,18,0.85)] md:h-7 md:w-7">
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 md:h-4 md:w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="10" cy="10" r="3" fill="currentColor" />
              <path d="M10 2v3M10 15v3M2 10h3M15 10h3" strokeLinecap="square" />
            </svg>
          </div>
          <div className="min-w-0 leading-none">
            <div className="truncate font-serif text-[18px] font-bold tracking-[-0.02em] md:text-[20px]">
              SignalDeck
            </div>
            <EditionDateBadge lastUpdated={lastUpdated} />
          </div>
        </div>

        {/* Mobile Quick Utility Buttons (Theme, Player, Settings Deck) */}
        <div className="no-drag flex shrink-0 items-center gap-1.5 md:hidden">
          <button
            type="button"
            onClick={onToggleTheme}
            className="keycap-btn h-8 w-8 p-0"
            title={isCarbon ? 'Switch to Broadsheet Paper theme' : 'Switch to Carbon Night Ops theme'}
            aria-label={isCarbon ? 'Switch to Paper theme' : 'Switch to Carbon theme'}
          >
            {isCarbon ? <Sun className="h-3.5 w-3.5 text-[#FF5722]" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {config?.widgets?.media !== false && (
            <button
              type="button"
              onClick={onToggleDockCollapsed}
              className={`keycap-btn h-8 w-8 p-0 ${
                dockOpen ? '!bg-[#151412] !text-[#F4F1EA]' : ''
              }`}
              title={dockOpen ? 'Close player' : 'Open media player'}
              aria-label={dockOpen ? 'Close player' : 'Open media player'}
            >
              <span className="h-2 w-2 rounded-full bg-[#FF0033]" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDrawer}
            className={`keycap-btn h-8 w-8 p-0 ${
              drawerOpen ? '!bg-[#151412] !text-[#F4F1EA]' : ''
            }`}
            title="Configure widgets & refresh settings"
            aria-label="Open Control Deck"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2 on Mobile / Center-Right Controls on Desktop */}
      <div className="no-drag flex w-full min-w-0 items-center justify-between gap-1.5 md:w-auto md:justify-end md:gap-2.5">
        <CountdownReadout
          status={status}
          refreshIntervalMinutes={config?.refreshIntervalMinutes}
          autoRefreshEnabled={config?.autoRefreshEnabled}
        />

        {/* Floating Desktop Widget LED Switches */}
        <div
          className="sd-desktop-widgets hidden items-center gap-1 border p-0.5 md:flex"
          style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
        >
          <button
            onClick={() => onToggleFloating('benchmarks', !benchOn)}
            className={`flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] transition ${
              benchOn
                ? 'bg-[#151412] text-[#F4F1EA]'
                : 'opacity-55 hover:opacity-100'
            }`}
            title="Toggle floating Artificial Analysis widget on desktop"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                benchOn ? 'bg-[#FF4D1C]' : 'bg-current opacity-40'
              }`}
            />
            BENCH
          </button>
          <button
            onClick={() => onToggleFloating('news', !newsOn)}
            className={`flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] transition ${
              newsOn
                ? 'bg-[#151412] text-[#F4F1EA]'
                : 'opacity-55 hover:opacity-100'
            }`}
            title="Toggle floating Antigravity news brief widget on desktop"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                newsOn ? 'bg-[#10B981]' : 'bg-current opacity-40'
              }`}
            />
            BRIEF
          </button>
          <button
            onClick={() => onToggleFloating('markets', !mktsOn)}
            className={`flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] transition ${
              mktsOn
                ? 'bg-[#151412] text-[#F4F1EA]'
                : 'opacity-55 hover:opacity-100'
            }`}
            title="Toggle floating Tech & Crypto markets widget on desktop"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mktsOn ? 'bg-[#F59E0B]' : 'bg-current opacity-40'
              }`}
            />
            MKTS
          </button>
          <button
            onClick={() => onToggleFloating('media', !mediaOn)}
            className={`flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] transition ${
              mediaOn
                ? 'bg-[#151412] text-[#F4F1EA]'
                : 'opacity-55 hover:opacity-100'
            }`}
            title="Toggle floating TP-1 Media Turntable widget (Ctrl+Shift+M)"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${mediaPlaying ? 'animate-led-blink' : ''}`}
              style={{
                backgroundColor: mediaOn || mediaPlaying ? mediaAccent : 'currentColor',
                opacity: mediaOn || mediaPlaying ? 1 : 0.4
              }}
            />
            MEDIA
          </button>
        </div>

        {/* Desktop Theme Switcher: PAPER / CARBON */}
        <button
          onClick={onToggleTheme}
          className="keycap-btn hidden px-2 py-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] md:inline-flex"
          title={isCarbon ? 'Switch to Broadsheet Paper theme' : 'Switch to Carbon Night Ops theme'}
        >
          {isCarbon ? <Sun className="h-3 w-3 text-[#FF5722]" /> : <Moon className="h-3 w-3" />}
          <span className="hidden xl:inline">{isCarbon ? 'PAPER' : 'CARBON'}</span>
        </button>

        {/* Desktop Docked Player Quick Controls: Toggle + Flip Left/Right */}
        {config?.widgets?.media !== false && (
          <div
            className="hidden items-center border md:flex"
            style={{ borderColor: 'var(--sd-rule)', backgroundColor: 'var(--sd-surface)' }}
          >
            <button
              onClick={onToggleDockCollapsed}
              className={`flex items-center gap-1 px-2 py-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.1em] transition ${
                dockOpen ? 'bg-[#151412] text-[#F4F1EA]' : 'opacity-70 hover:opacity-100'
              }`}
              title={dockOpen ? 'Collapse player to slim rail' : 'Expand docked player'}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF0033]" />
              <span className="hidden lg:inline">PLAYER</span>
            </button>
            <button
              onClick={onFlipDock}
              className="sd-dock-flip-btn border-l px-1.5 py-1.5 opacity-75 transition hover:opacity-100"
              style={{ borderColor: 'var(--sd-rule-soft)' }}
              title={`Shift player dock to ${dockSide === 'right' ? 'Left' : 'Right'}`}
            >
              {dockSide === 'right' ? <PanelLeft className="h-3 w-3" /> : <PanelRight className="h-3 w-3" />}
            </button>
          </div>
        )}

        {/* Primary Action Buttons: ASK AGY + SYNC NOW (single-line, never clips) */}
        <div className="flex shrink-0 items-center gap-1.5 md:gap-2.5">
          {/* Local Antigravity AI Copilot Trigger */}
          <button
            onClick={onToggleAi}
            className={`keycap-btn shrink-0 whitespace-nowrap px-2 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.08em] md:px-2.5 md:text-[9.5px] md:tracking-[0.12em] ${
              aiOpen ? '!border-[#10B981] !bg-[#151412] !text-[#10B981]' : ''
            }`}
            title="Ask local Antigravity about anything on screen (Ctrl+K)"
          >
            <MessageSquare className="h-3 w-3 shrink-0 text-[#10B981]" />
            <span>ASK AGY</span>
          </button>

          {/* Primary Refresh Keycap */}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="keycap-orange shrink-0 whitespace-nowrap px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.08em] md:px-3 md:text-[10px] md:tracking-[0.12em]"
            title="Refresh Artificial Analysis, LMArena & Antigravity news now"
          >
            <RefreshCw className={`h-3 w-3 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'SYNCING' : 'SYNC NOW'}</span>
          </button>

          {/* Desktop Deck / Settings Drawer Button */}
          <button
            onClick={onToggleDrawer}
            className={`keycap-btn hidden shrink-0 whitespace-nowrap px-2.5 py-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] md:inline-flex ${
              drawerOpen ? '!bg-[#151412] !text-[#F4F1EA]' : ''
            }`}
            title="Configure widgets & refresh settings"
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>DECK</span>
          </button>
        </div>
      </div>

      {/* Window Controls */}
      <div className="sd-window-controls no-drag flex items-center gap-0.5 pl-2">
        <button
          onClick={() => control('toggle-pin')}
          className={`p-1.5 transition hover:opacity-100 ${pinned ? 'text-[#FF4D1C] opacity-100' : 'opacity-50'}`}
          title="Pin window on top"
        >
          <Pin className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => control('minimize')}
          className="p-1.5 opacity-60 transition hover:opacity-100"
          title="Minimize"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => control('maximize')}
          className="p-1.5 opacity-60 transition hover:opacity-100"
          title="Maximize"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={() => control('hide')}
          className="p-1.5 opacity-60 transition hover:text-[#FF4D1C] hover:opacity-100"
          title="Hide to system tray"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
});

export default TitleBar;
