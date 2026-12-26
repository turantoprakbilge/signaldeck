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
  PanelRight,
  Headphones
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
      <svg viewBox="0 0 28 28" aria-hidden="true" className="h-5 w-5 shrink-0 -rotate-90 md:h-[26px] md:w-[26px]">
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
          className="max-w-[96px] truncate font-mono text-[9px] uppercase tracking-[0.06em] md:max-w-[126px] md:text-[9px] md:tracking-[0.08em]"
          style={{ color: 'var(--sd-ink-muted)' }}
        >
          {isRefreshing ? (status?.phase || 'updating') : `Auto ${refreshIntervalMinutes || 60}m`}
        </div>
      </div>
    </div>
  );
});

const EditionDateBadge = React.memo(function EditionDateBadge({ lastUpdated }) {
  const editionDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  }).format(new Date()).toUpperCase();

  const updatedTime = lastUpdated
    ? new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date(lastUpdated))
    : null;

  return (
    <div
      className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.12em]"
      style={{ color: 'var(--sd-ink-muted)' }}
    >
      <span>{editionDate}</span>
      <span className="opacity-45" aria-hidden="true">/</span>
      <span className="tabular-nums">
        {updatedTime ? `Ed. ${updatedTime}` : 'Live'}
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
          <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#141311] bg-[#FF4D1C] text-[#FAF7F0] shadow-[2px_2px_0_rgba(20,19,17,0.85)]">
            <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="10" cy="10" r="3" fill="currentColor" />
              <path d="M10 2v3M10 15v3M2 10h3M15 10h3" strokeLinecap="square" />
            </svg>
          </div>
          <div className="min-w-0 leading-none">
            <div className="truncate font-serif text-[19px] font-bold tracking-[-0.025em] md:text-[21px]" translate="no">
              SignalDeck
            </div>
            <EditionDateBadge lastUpdated={lastUpdated} />
          </div>
        </div>

        {/* Mobile Quick Utility Buttons (Theme, Media Player, Settings Deck) */}
        <div className="no-drag flex shrink-0 items-center gap-1.5 md:hidden">
          <button
            type="button"
            onClick={() => {
              try { window.DeckUpdateBridge?.triggerHaptic?.('tick'); } catch {}
              onToggleTheme();
            }}
            className="keycap-btn h-9 w-9 p-0"
            title={isCarbon ? 'Switch to Broadsheet Paper theme' : 'Switch to Carbon Night Ops theme'}
            aria-label={isCarbon ? 'Switch to Paper theme' : 'Switch to Carbon theme'}
          >
            {isCarbon ? <Sun className="h-4 w-4 text-[#FF7A4D]" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>

          {config?.widgets?.media !== false && (
            <button
              type="button"
              onClick={() => {
                try { window.DeckUpdateBridge?.triggerHaptic?.('tick'); } catch {}
                onToggleDockCollapsed();
              }}
              aria-pressed={dockOpen}
              className={`keycap-btn relative h-9 w-9 p-0 ${
                dockOpen ? 'sd-chip-active-imp' : ''
              }`}
              title={dockOpen ? 'Close media studio' : 'Open media studio'}
              aria-label={dockOpen ? 'Close media studio' : 'Open media studio'}
            >
              <Headphones className="h-4 w-4" aria-hidden="true" />
              {mediaPlaying && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 h-2 w-2 animate-led-blink rounded-full border border-[#141311]"
                  style={{ backgroundColor: mediaAccent }}
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              try { window.DeckUpdateBridge?.triggerHaptic?.('tick'); } catch {}
              onToggleDrawer();
            }}
            aria-pressed={drawerOpen}
            className={`keycap-btn h-9 w-9 p-0 ${
              drawerOpen ? 'sd-chip-active-imp' : ''
            }`}
            title="Configure widgets & refresh settings"
            aria-label="Open Control Deck"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Row 2 on Mobile / Center-Right Controls on Desktop */}
      <div className="no-drag flex w-full min-w-0 items-center justify-between gap-1.5 md:w-auto md:justify-end md:gap-2">
        <CountdownReadout
          status={status}
          refreshIntervalMinutes={config?.refreshIntervalMinutes}
          autoRefreshEnabled={config?.autoRefreshEnabled}
        />

        {/* Floating Desktop Widget LED Switches (shown on wide desktops so 1280px never crowds) */}
        <div
          className="sd-desktop-widgets hidden shrink-0 items-center gap-0.5 border p-0.5 min-[1360px]:flex"
          style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
        >
          <button
            type="button"
            aria-pressed={benchOn}
            onClick={() => onToggleFloating('benchmarks', !benchOn)}
            className={`sd-press-chip flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
              benchOn
                ? 'sd-chip-active'
                : 'border border-transparent opacity-60 hover:opacity-100'
            }`}
            title="Toggle floating Artificial Analysis widget on desktop"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                benchOn ? 'bg-[#FF4D1C]' : 'bg-current opacity-40'
              }`}
            />
            BENCH
          </button>
          <button
            type="button"
            aria-pressed={newsOn}
            onClick={() => onToggleFloating('news', !newsOn)}
            className={`sd-press-chip flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
              newsOn
                ? 'sd-chip-active'
                : 'border border-transparent opacity-60 hover:opacity-100'
            }`}
            title="Toggle floating Antigravity news brief widget on desktop"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                newsOn ? 'bg-[#10B981]' : 'bg-current opacity-40'
              }`}
            />
            BRIEF
          </button>
          <button
            type="button"
            aria-pressed={mktsOn}
            onClick={() => onToggleFloating('markets', !mktsOn)}
            className={`sd-press-chip flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
              mktsOn
                ? 'sd-chip-active'
                : 'border border-transparent opacity-60 hover:opacity-100'
            }`}
            title="Toggle floating Tech & Crypto markets widget on desktop"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                mktsOn ? 'bg-[#F59E0B]' : 'bg-current opacity-40'
              }`}
            />
            MKTS
          </button>
          <button
            type="button"
            aria-pressed={mediaOn}
            onClick={() => onToggleFloating('media', !mediaOn)}
            className={`sd-press-chip flex items-center gap-1.5 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
              mediaOn
                ? 'sd-chip-active'
                : 'border border-transparent opacity-60 hover:opacity-100'
            }`}
            title="Toggle floating TP-1 Media Turntable widget (Ctrl+Shift+M)"
          >
            <span
              aria-hidden="true"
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
          type="button"
          aria-label={isCarbon ? 'Switch to Broadsheet Paper theme' : 'Switch to Carbon Night Ops theme'}
          onClick={onToggleTheme}
          className="keycap-btn hidden shrink-0 px-2 py-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] md:inline-flex"
          title={isCarbon ? 'Switch to Broadsheet Paper theme' : 'Switch to Carbon Night Ops theme'}
        >
          {isCarbon ? <Sun className="h-3 w-3 text-[#FF5722]" aria-hidden="true" /> : <Moon className="h-3 w-3" aria-hidden="true" />}
          <span className="hidden xl:inline">{isCarbon ? 'PAPER' : 'CARBON'}</span>
        </button>

        {/* Desktop Docked Player Quick Controls: Toggle + Flip Left/Right */}
        {config?.widgets?.media !== false && (
          <div
            className="hidden shrink-0 items-center border md:flex"
            style={{ borderColor: 'var(--sd-rule)', backgroundColor: 'var(--sd-surface)' }}
          >
            <button
              type="button"
              aria-pressed={dockOpen}
              onClick={onToggleDockCollapsed}
              className={`sd-press-chip flex items-center gap-1.5 px-2 py-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.09em] ${
                dockOpen ? 'sd-chip-active-imp' : 'opacity-75 hover:opacity-100'
              }`}
              title={dockOpen ? 'Collapse player to slim rail' : 'Expand docked player'}
              aria-label={dockOpen ? 'Collapse media player' : 'Expand media player'}
            >
              <Headphones className="h-3.5 w-3.5 shrink-0 lg:hidden" aria-hidden="true" />
              <span
                aria-hidden="true"
                className={`hidden h-1.5 w-1.5 rounded-full lg:inline-block ${mediaPlaying ? 'animate-led-blink' : ''}`}
                style={{ backgroundColor: mediaPlaying ? mediaAccent : '#FF0033' }}
              />
              <span className="hidden lg:inline">Player</span>
            </button>
            <button
              type="button"
              aria-label={`Shift player dock to ${dockSide === 'right' ? 'Left' : 'Right'}`}
              onClick={onFlipDock}
              className="sd-dock-flip-btn border-l px-1.5 py-1.5 opacity-75 transition-[opacity,transform] active:scale-90 hover:opacity-100"
              style={{ borderColor: 'var(--sd-rule-soft)' }}
              title={`Shift player dock to ${dockSide === 'right' ? 'Left' : 'Right'}`}
            >
              {dockSide === 'right' ? <PanelLeft className="h-3 w-3" aria-hidden="true" /> : <PanelRight className="h-3 w-3" aria-hidden="true" />}
            </button>
          </div>
        )}

        {/* Primary Action Buttons: ASK AGY + SYNC NOW (single-line, never clips) */}
        <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
          {/* Local Antigravity AI Copilot Trigger */}
          <button
            type="button"
            aria-pressed={aiOpen}
            onClick={onToggleAi}
            className={`keycap-btn shrink-0 whitespace-nowrap px-2.5 py-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.08em] md:py-1.5 md:tracking-[0.1em] ${
              aiOpen ? 'sd-ai-open-btn' : ''
            }`}
            title="Ask local Antigravity about anything on screen (Ctrl+K)"
          >
            <MessageSquare className="h-3 w-3 shrink-0 sd-text-positive" aria-hidden="true" />
            <span>Ask AGY</span>
          </button>

          {/* Primary Refresh Keycap */}
          <button
            type="button"
            onClick={() => {
              try { window.DeckUpdateBridge?.triggerHaptic?.('confirm'); } catch {}
              onRefresh();
            }}
            disabled={isRefreshing}
            className="keycap-orange shrink-0 whitespace-nowrap px-3 py-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.08em] md:py-1.5 md:text-[10px] md:tracking-[0.1em]"
            title="Refresh Artificial Analysis, LMArena & Antigravity news now"
          >
            <RefreshCw className={`h-3 w-3 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isRefreshing ? 'Syncing…' : 'Sync Now'}</span>
          </button>

          {/* Desktop Deck / Settings Drawer Button */}
          <button
            type="button"
            aria-pressed={drawerOpen}
            onClick={onToggleDrawer}
            className={`keycap-btn hidden shrink-0 whitespace-nowrap px-2.5 py-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] md:inline-flex ${
              drawerOpen ? 'sd-chip-active-imp' : ''
            }`}
            title="Configure widgets & refresh settings"
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            <span>Deck</span>
          </button>
        </div>
      </div>

      {/* Window Controls */}
      <div className="sd-window-controls no-drag flex shrink-0 items-center gap-0.5 pl-1.5">
        <button
          type="button"
          onClick={() => control('toggle-pin')}
          aria-label={pinned ? 'Unpin window from top' : 'Pin window on top'}
          aria-pressed={pinned}
          className={`p-1.5 transition-[color,opacity,transform] active:scale-90 hover:opacity-100 ${pinned ? 'text-[#FF4D1C] opacity-100' : 'opacity-50'}`}
          title="Pin window on top"
        >
          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => control('minimize')}
          aria-label="Minimize window"
          className="p-1.5 opacity-60 transition-[opacity,transform] active:scale-90 hover:opacity-100"
          title="Minimize"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => control('maximize')}
          aria-label="Maximize or restore window"
          className="p-1.5 opacity-60 transition-[opacity,transform] active:scale-90 hover:opacity-100"
          title="Maximize"
        >
          <Square className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => control('hide')}
          aria-label="Hide to system tray"
          className="p-1.5 opacity-60 transition-[color,opacity,transform] active:scale-90 hover:text-[#FF4D1C] hover:opacity-100"
          title="Hide to system tray"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
});

export default TitleBar;
