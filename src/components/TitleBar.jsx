import React from 'react';
import {
  Minus,
  Square,
  Pin,
  X,
  RefreshCw,
  SlidersHorizontal,
  Activity,
  Newspaper
} from 'lucide-react';
import { formatCountdown, formatRelativeTime } from '../lib/format';

function CountdownRing({ nextRefreshAt, intervalMinutes, nowMs, isRefreshing, autoEnabled }) {
  const radius = 11;
  const circumference = 2 * Math.PI * radius;
  const intervalMs = Math.max(5, intervalMinutes || 60) * 60 * 1000;
  let progress = 0;

  if (autoEnabled && nextRefreshAt && !isRefreshing) {
    const remaining = Math.max(0, Date.parse(nextRefreshAt) - nowMs);
    progress = Math.max(0, Math.min(1, 1 - remaining / intervalMs));
  } else if (isRefreshing) {
    progress = 0.72;
  }

  const dashOffset = circumference * (1 - progress);

  return (
    <div
      className="no-drag flex items-center gap-2 rounded-full border border-white/10 bg-obsidian-800/80 px-2.5 py-1"
      title={autoEnabled ? `Next auto-refresh in ${formatCountdown(nextRefreshAt, nowMs)}` : 'Auto-refresh paused'}
    >
      <svg width="26" height="26" viewBox="0 0 28 28" className="shrink-0 -rotate-90">
        <circle
          cx="14"
          cy="14"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth="2.5"
        />
        <circle
          cx="14"
          cy="14"
          r={radius}
          fill="none"
          stroke={isRefreshing ? '#F59E0B' : autoEnabled ? '#22D3EE' : '#64748B'}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={isRefreshing ? 'animate-pulse' : 'transition-all duration-700'}
        />
      </svg>
      <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-200">
        {isRefreshing ? 'SYNC' : autoEnabled ? formatCountdown(nextRefreshAt, nowMs) : 'PAUSED'}
      </span>
    </div>
  );
}

export default function TitleBar({
  status,
  config,
  lastUpdated,
  nowMs,
  onRefresh,
  onToggleDrawer,
  drawerOpen,
  onToggleFloating
}) {
  const isRefreshing = Boolean(status?.isRefreshing);
  const phase = status?.phase || 'idle';
  const phaseLabel = isRefreshing
    ? status?.message || 'Refreshing...'
    : phase === 'error'
    ? status?.message || 'Refresh warning'
    : lastUpdated
    ? `Updated ${formatRelativeTime(lastUpdated)}`
    : 'Awaiting first sync';

  const pillColors = isRefreshing
    ? 'border-amber-400/35 bg-amber-500/12 text-amber-200'
    : phase === 'error'
    ? 'border-rose-400/35 bg-rose-500/12 text-rose-200'
    : 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200';

  const dotColor = isRefreshing
    ? 'bg-amber-400 animate-ping'
    : phase === 'error'
    ? 'bg-rose-400'
    : 'bg-emerald-400';

  const floatBench = Boolean(config?.floatingWidgets?.benchmarks?.enabled);
  const floatNews = Boolean(config?.floatingWidgets?.news?.enabled);
  const pinned = Boolean(config?.alwaysOnTop);

  return (
    <header className="drag-region flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] bg-obsidian-950/90 px-4 backdrop-blur-xl">
      {/* Left: Brand mark & mission control subtitle */}
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/30 bg-gradient-to-br from-obsidian-750 to-obsidian-900 shadow-lg shadow-amber-500/10">
          <div className="flex items-end gap-[2px]">
            <span className="h-2 w-[3px] rounded-full bg-signal-amber" />
            <span className="h-3.5 w-[3px] rounded-full bg-amber-300" />
            <span className="h-[18px] w-[3px] rounded-full bg-signal-cyan" />
            <span className="h-2.5 w-[3px] rounded-full bg-signal-emerald" />
          </div>
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <span className="text-[15px] font-bold tracking-tight text-white">SignalDeck</span>
            <span className="rounded border border-cyan-400/25 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-cyan-300">
              Live
            </span>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            AI Benchmarks &middot; Antigravity Briefing
          </p>
        </div>

        {/* Status Phase Pill */}
        <div className={`no-drag ml-3 hidden items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium xl:flex ${pillColors}`}>
          <span className="relative flex h-2 w-2">
            <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${dotColor}`} />
            <span className={`relative inline-flex h-2 w-2 rounded-full ${isRefreshing ? 'bg-amber-400' : phase === 'error' ? 'bg-rose-400' : 'bg-emerald-400'}`} />
          </span>
          <span className="max-w-[260px] truncate">{phaseLabel}</span>
        </div>
      </div>

      {/* Right: Countdown + Quick Floating Widget Pills + Actions + Window Controls */}
      <div className="no-drag flex items-center gap-2">
        <CountdownRing
          nextRefreshAt={status?.nextRefreshAt}
          intervalMinutes={config?.refreshIntervalMinutes || 60}
          nowMs={nowMs}
          isRefreshing={isRefreshing}
          autoEnabled={config?.autoRefreshEnabled !== false}
        />

        {/* Quick Floating Desktop Widget Pills */}
        <div className="hidden items-center gap-1 rounded-full border border-white/10 bg-obsidian-800/70 p-0.5 md:flex">
          <button
            onClick={() => onToggleFloating('benchmarks', !floatBench)}
            title="Toggle Floating Benchmark Widget"
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              floatBench
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/35'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="h-3 w-3" />
            <span>Float Elo</span>
          </button>
          <button
            onClick={() => onToggleFloating('news', !floatNews)}
            title="Toggle Floating News Brief Widget"
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              floatNews
                ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/35'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Newspaper className="h-3 w-3" />
            <span>Float News</span>
          </button>
        </div>

        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-[12px] font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-55"
          title="Refresh benchmarks & run Antigravity summarization now"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Syncing' : 'Refresh'}</span>
        </button>

        <button
          onClick={onToggleDrawer}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition ${
            drawerOpen
              ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-100'
              : 'border-white/10 bg-obsidian-800/80 text-slate-300 hover:border-white/20 hover:text-white'
          }`}
          title="Widgets & Settings"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Widgets</span>
        </button>

        <div className="ml-1 flex items-center gap-0.5 border-l border-white/10 pl-2">
          <button
            onClick={() => window.signalDeck?.windowControl('toggle-pin')}
            title={pinned ? 'Unpin window' : 'Pin window on top'}
            className={`rounded-md p-1.5 transition ${
              pinned ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => window.signalDeck?.windowControl('minimize')}
            title="Minimize"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => window.signalDeck?.windowControl('maximize')}
            title="Maximize / Restore"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            onClick={() => window.signalDeck?.windowControl('close-to-tray')}
            title="Hide to System Tray"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-500/25 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
