import React from 'react';
import { Sparkles, Crosshair, Radio, RefreshCw } from 'lucide-react';
import { formatRelativeTime } from '../lib/format';

export default function BriefingWidget({ brief, stats, onForceBrief, isRefreshing }) {
  const isAgy = brief?.generatedBy === 'agy';

  return (
    <section className="mc-card mc-card-hover relative overflow-hidden rounded-2xl p-5">
      {/* Subtle amber intelligence glow */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-amber-500/10 blur-3xl" />

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-bold tracking-tight text-white">
                Antigravity Hourly Briefing
              </h2>
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${
                  isAgy
                    ? 'border-cyan-400/30 bg-cyan-500/12 text-cyan-300'
                    : 'border-slate-500/30 bg-slate-500/15 text-slate-300'
                }`}
              >
                {isAgy ? 'Local agy Dispatch' : 'Auto Digest'}
              </span>
            </div>
            <p className="font-mono text-[10px] text-slate-400">
              {brief?.generatedAt ? `Filed ${formatRelativeTime(brief.generatedAt)}` : 'Pending first dispatch'}
              {stats?.newlySummarizedCount ? ` · +${stats.newlySummarizedCount} new analyzed` : ''}
            </p>
          </div>
        </div>

        <button
          onClick={onForceBrief}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-obsidian-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-amber-400/35 hover:text-amber-200 disabled:opacity-50"
          title="Regenerate briefing"
        >
          <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Redraft</span>
        </button>
      </div>

      {brief ? (
        <div className="relative mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
              <Radio className="h-3 w-3" />
              <span>What Actually Matters This Hour</span>
            </div>
            <h3 className="mb-3 text-[18px] font-bold leading-snug tracking-tight text-white">
              {brief.headline}
            </h3>
            <ul className="space-y-2">
              {(brief.bullets || []).map((b, i) => (
                <li key={i} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-slate-200">
                  <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-amber-400/35 bg-amber-500/15 font-mono text-[9.5px] font-bold text-amber-300">
                    {i + 1}
                  </span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/[0.07] to-obsidian-900/70 p-4">
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                <Crosshair className="h-3.5 w-3.5" />
                <span>Benchmark Watch</span>
              </div>
              <p className="text-[13px] leading-relaxed text-slate-200">
                {brief.benchmarkTakeaway || 'Live LMArena and SWE-bench Verified trackers are active.'}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.07] pt-3 font-mono text-[10px] text-slate-400">
              <span>Feeds: 5 live</span>
              <span>&middot;</span>
              <span>Reused cache: {stats?.reusedCount ?? 0}</span>
              {stats?.lastRefreshDurationMs ? (
                <>
                  <span>&middot;</span>
                  <span>{(stats.lastRefreshDurationMs / 1000).toFixed(1)}s sync</span>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-white/10 p-6 text-center text-[13px] text-slate-400">
          No executive briefing cached yet. Click <span className="text-amber-300">Refresh</span> to run your first local Antigravity intelligence sweep.
        </div>
      )}
    </section>
  );
}
