import React from 'react';
import { RefreshCw, Radio, MessageSquare } from 'lucide-react';
import { formatRelativeTime } from '../lib/format';

const BriefingWidget = React.memo(function BriefingWidget({ brief, stats, isRefreshing, refreshStatus, onForceBrief, onAskAboutBrief }) {
  const headline = brief?.headline || 'Awaiting First Antigravity Dispatch';
  const bullets = brief?.bullets || [];
  const takeaway = brief?.benchmarkTakeaway || '';
  const showLiveStream = Boolean(isRefreshing && refreshStatus?.streamText);

  return (
    <section
      className="sd-contain-widget animate-fade-in border-b-2 pb-5"
      style={{ borderColor: 'var(--sd-rule)' }}
    >
      {/* Dateline Strip */}
      <div
        className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2 font-mono text-[9px] uppercase tracking-[0.12em]"
        style={{ borderColor: 'var(--sd-rule-soft)', color: 'var(--sd-ink-muted)' }}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Radio className="h-3 w-3 shrink-0 text-[#FF4D1C]" />
          <span className="font-bold" style={{ color: 'var(--sd-ink)' }}>
            Hourly Brief
          </span>
          <span className="opacity-40">//</span>
          <span>
            {brief?.generatedBy === 'agy' ? 'AGY Local' : 'Live Feed'}
          </span>
          {brief?.generatedAt && (
            <>
              <span className="opacity-40">·</span>
              <span className="tabular-nums">{formatRelativeTime(brief.generatedAt)}</span>
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onAskAboutBrief && (
            <button
              onClick={() => onAskAboutBrief(brief)}
              className="keycap-btn px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em]"
              title="Ask local Antigravity to expand on this brief"
            >
              <MessageSquare className="h-2.5 w-2.5 text-[#10B981]" />
              ASK AGY
            </button>
          )}
          <button
            onClick={onForceBrief}
            disabled={isRefreshing}
            className="keycap-btn px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]"
            title="Regenerate hourly brief via local Antigravity"
          >
            <RefreshCw className={`h-2.5 w-2.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            RE-BRIEF
          </button>
        </div>
      </div>

      {/* Live Streaming Draft Preview while Antigravity writes */}
      {showLiveStream && (
        <div
          className="mb-3 border-l-[3px] border-[#10B981] px-3 py-2"
          style={{ backgroundColor: 'var(--sd-surface-alt)' }}
        >
          <div className="mb-1 flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#10B981]">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 animate-led-blink rounded-full bg-[#10B981]" />
              Live Stream // {refreshStatus?.streamLabel || (refreshStatus?.streamKind === 'brief' ? 'Hourly Brief' : 'News Summaries')}
            </span>
            {refreshStatus?.streamTtftMs != null && (
              <span style={{ color: 'var(--sd-ink-muted)' }}>
                1st {(refreshStatus.streamTtftMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>
          <p
            className="whitespace-pre-wrap text-[12px] leading-[1.45]"
            style={{ color: 'var(--sd-ink-secondary)', overflowWrap: 'anywhere' }}
          >
            {refreshStatus.streamText}
            <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-[#FF4D1C] align-middle" />
          </p>
        </div>
      )}

      {/* Editorial Display Headline */}
      <h1 className="break-words font-serif text-[22px] font-bold leading-[1.14] tracking-[-0.02em] sm:text-[30px] sm:leading-[1.12]">
        {headline}
      </h1>

      {/* 3 Numbered Executive Dispatches */}
      {bullets.length > 0 && (
        <ol className="mt-4 space-y-2.5">
          {bullets.map((b, i) => (
            <li
              key={i}
              className="flex items-start gap-3 border-t pt-2.5 text-[13px] leading-[1.45]"
              style={{
                borderColor: 'var(--sd-rule-faint)',
                color: 'var(--sd-ink-secondary)'
              }}
            >
              <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold text-[#FF4D1C] tabular-nums">
                0{i + 1}
              </span>
              <span>{b}</span>
            </li>
          ))}
        </ol>
      )}

      {/* International Orange Benchmark Watch Callout */}
      {takeaway && (
        <div
          className="mt-4 border-l-[3px] border-[#FF4D1C] px-3.5 py-2.5"
          style={{ backgroundColor: 'var(--sd-accent-soft)' }}
        >
          <div className="mb-1 flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#FF4D1C]">
            <span>Benchmark Watch</span>
            {stats?.reusedCount !== undefined && (
              <span style={{ color: 'var(--sd-ink-muted)' }}>
                +{stats.newlySummarizedCount || 0} NEW · {stats.reusedCount || 0} CACHED
              </span>
            )}
          </div>
          <p
            className="text-[12.5px] font-medium leading-[1.42]"
            style={{ color: 'var(--sd-ink)' }}
          >
            {takeaway}
          </p>
        </div>
      )}
    </section>
  );
});

export default BriefingWidget;
