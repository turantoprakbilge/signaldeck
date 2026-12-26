import React from 'react';
import { RefreshCw, Radio, MessageSquare } from 'lucide-react';
import { formatRelativeTime } from '../lib/format';
import StreamingMarkdown from './StreamingMarkdown';
import { BriefingSkeleton } from './SkeletonBlock';

const BriefingWidget = React.memo(function BriefingWidget({
  brief,
  stats,
  loading = false,
  isRefreshing,
  refreshStatus,
  onForceBrief,
  onAskAboutBrief
}) {
  const headline = brief?.headline || 'Awaiting First Antigravity Dispatch';
  const bullets = brief?.bullets || [];
  const takeaway = brief?.benchmarkTakeaway || '';
  const showLiveStream = Boolean(isRefreshing && refreshStatus?.streamText);

  return (
    <section
      className="sd-editorial-card sd-contain-widget overflow-hidden"
    >
      <div className="h-[3px] w-full bg-[#FF4D1C]" aria-hidden="true" />
      <div className="p-3.5 sm:p-4">
        {/* Dateline Strip */}
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5 font-mono text-[9.5px] uppercase tracking-[0.11em]"
          style={{ borderColor: 'var(--sd-rule-soft)', color: 'var(--sd-ink-muted)' }}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Radio className="h-3.5 w-3.5 shrink-0 sd-text-accent" aria-hidden="true" />
            <span className="font-bold" style={{ color: 'var(--sd-ink)' }}>
              Hourly Brief
            </span>
            <span className="opacity-40" aria-hidden="true">/</span>
            <span>
              {brief?.generatedBy === 'agy' ? 'AGY Local' : 'Live Feed'}
            </span>
            {brief?.generatedAt && (
              <>
                <span className="opacity-40" aria-hidden="true">·</span>
                <span className="tabular-nums">{formatRelativeTime(brief.generatedAt)}</span>
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onAskAboutBrief && (
              <button
                type="button"
                onClick={() => onAskAboutBrief(brief)}
                className="keycap-btn px-2 py-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.08em]"
                title="Ask local Antigravity to expand on this brief"
              >
                <MessageSquare className="h-3 w-3 sd-text-positive" aria-hidden="true" />
                <span>Ask AGY</span>
              </button>
            )}
            <button
              type="button"
              onClick={onForceBrief}
              disabled={isRefreshing}
              className="keycap-btn px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em]"
              title="Regenerate hourly brief via local Antigravity"
            >
              <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Re-Brief</span>
            </button>
          </div>
        </div>

        {/* Live Streaming Draft Preview while Antigravity writes */}
        {showLiveStream && (
          <div
            className="mb-3 border-l-[3px] border-[#10B981] px-3 py-2"
            style={{ backgroundColor: 'var(--sd-surface-alt)' }}
          >
            <div className="mb-1 flex items-center justify-between font-mono text-[9.5px] font-bold uppercase tracking-[0.1em] sd-text-positive">
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-1.5 w-1.5 animate-led-blink rounded-full bg-[#10B981]" />
                Live Stream · {refreshStatus?.streamLabel || (refreshStatus?.streamKind === 'brief' ? 'Hourly Brief' : 'News Summaries')}
              </span>
              {refreshStatus?.streamTtftMs != null && (
                <span className="tabular-nums" style={{ color: 'var(--sd-ink-muted)' }}>
                  1st {(refreshStatus.streamTtftMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>
            <StreamingMarkdown
              text={refreshStatus.streamText}
              isStreaming={true}
              compact={true}
              showCursor={true}
            />
          </div>
        )}

        {loading && !brief ? (
          <BriefingSkeleton />
        ) : (
          <>
            {/* Editorial Display Headline */}
            <h1 className="break-words font-serif text-[22px] font-bold leading-[1.15] tracking-[-0.02em] sm:text-[28px] sm:leading-[1.12]">
              {headline}
            </h1>

            {/* 3 Numbered Executive Dispatches */}
            {bullets.length > 0 && (
              <ol className="mt-4 space-y-2.5">
                {bullets.map((b, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 border-t pt-2.5 text-[13.5px] leading-[1.48]"
                    style={{
                      borderColor: 'var(--sd-rule-faint)',
                      color: 'var(--sd-ink-secondary)'
                    }}
                  >
                    <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold sd-text-accent tabular-nums">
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
                className="mt-4 border border-l-[3px] px-3.5 py-2.5"
                style={{
                  borderColor: 'var(--sd-rule-soft)',
                  borderLeftColor: '#FF4D1C',
                  backgroundColor: 'var(--sd-accent-soft)'
                }}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] sd-text-accent">
                  <span>Benchmark Watch</span>
                  {stats?.reusedCount !== undefined && (
                    <span className="tabular-nums" style={{ color: 'var(--sd-ink-muted)' }}>
                      +{stats.newlySummarizedCount || 0} new · {stats.reusedCount || 0} cached
                    </span>
                  )}
                </div>
                <p
                  className="text-[13px] font-medium leading-[1.45]"
                  style={{ color: 'var(--sd-ink)' }}
                >
                  {takeaway}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
});

export default BriefingWidget;
