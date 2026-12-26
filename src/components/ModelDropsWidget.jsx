import React, { useMemo, useState } from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getOrgLogos } from '../lib/logos';
import { formatContext, formatPrice, formatParams, getOrgColor, openExternal } from '../lib/format';
import { CompactRowsSkeleton } from './SkeletonBlock';

const ModelDropsWidget = React.memo(function ModelDropsWidget({ epoch, openrouter, loading = false, onAskAboutDrop }) {
  const [tab, setTab] = useState('epoch');
  const epochDrops = useMemo(() => (epoch?.recentDrops || []).slice(0, 10), [epoch?.recentDrops]);
  const orDrops = useMemo(
    () =>
      [...(openrouter?.models || [])]
        .sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0))
        .slice(0, 10),
    [openrouter?.models]
  );

  const latestEpochDate = epoch?.latestDate || epochDrops[0]?.publicationDate || null;
  const latestOrDate =
    openrouter?.latestDate || (orDrops[0]?.createdAt ? orDrops[0].createdAt.slice(0, 10) : null);
  const subtitle =
    tab === 'epoch'
      ? `All AI Models · ${latestEpochDate || '—'}`
      : `Live Catalog · ${latestOrDate || '—'}`;
  const sourceUrl =
    tab === 'epoch'
      ? epoch?.sourceUrl || 'https://epoch.ai/data/ai-models'
      : openrouter?.sourceUrl || 'https://openrouter.ai/models';

  const safeFirstUrl = (raw) => String(raw || '').match(/https?:\/\/[^\s<>")'\]]+/)?.[0] || '';
  const activeRows = tab === 'epoch' ? epochDrops : orDrops;

  return (
    <section className="sd-editorial-card sd-contain-widget flex h-full min-w-0 flex-col overflow-hidden">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-3.5"
        style={{ borderColor: 'var(--sd-rule-soft)' }}
      >
        <div>
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.13em]">
            <span>Release Ledger</span>
            <button
              type="button"
              aria-label={`Open ${tab === 'epoch' ? 'Epoch AI' : 'OpenRouter'} source`}
              onClick={() => openExternal(sourceUrl)}
              className="opacity-65 transition hover:sd-text-accent hover:opacity-100"
              title={`Open ${tab === 'epoch' ? 'Epoch AI' : 'OpenRouter'} source`}
            >
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div
            className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em]"
            style={{ color: 'var(--sd-ink-muted)' }}
          >
            {subtitle}
          </div>
        </div>
        <div className="flex gap-1">
          {['epoch', 'openrouter'].map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={tab === k}
              onClick={() => setTab(k)}
              className={`sd-press-chip px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.07em] ${
                tab === k ? 'sd-chip-active' : 'border opacity-80 hover:opacity-100'
              }`}
              style={tab === k ? undefined : { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
            >
              {k === 'epoch' ? 'Epoch AI' : 'OpenRouter'}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Rows */}
      <div
        key={tab}
        className="sd-panel-fade flex-1 divide-y px-3 sm:px-3.5"
        style={{ borderColor: 'var(--sd-rule-faint)' }}
      >
        {loading && activeRows.length === 0 ? (
          <CompactRowsSkeleton rows={6} />
        ) : activeRows.length === 0 ? (
          <div className="py-10 text-center font-mono text-[11px]" style={{ color: 'var(--sd-ink-muted)' }}>
            No {tab === 'epoch' ? 'Epoch AI' : 'OpenRouter'} releases loaded yet.
          </div>
        ) : tab === 'epoch' ? (
          epochDrops.map((d) => {
            const color = getOrgColor(d.orgLabel);
            const params = formatParams(d.parameters);
            const href = safeFirstUrl(d.link);
            const isLimited = /limited/i.test(d.accessibility || '');
            return (
              <div
                key={`${d.publicationDate}-${d.model}`}
                className="flex items-center justify-between gap-2 py-2.5"
                style={{ borderColor: 'var(--sd-rule-faint)' }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="w-9 shrink-0 font-mono text-[9.5px] tabular-nums"
                    style={{ color: 'var(--sd-ink-muted)' }}
                  >
                    {d.publicationDate.slice(5)}
                  </span>
                  <span aria-hidden="true" className="h-3 w-0.5 shrink-0" style={{ backgroundColor: color }} />
                  <BrandLogo
                    src={getOrgLogos(d.orgLabel).primary}
                    fallbackSrc={getOrgLogos(d.orgLabel).fallback}
                    label={d.orgLabel}
                    color={color}
                    size={18}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-semibold">{d.model}</div>
                    <div
                      className="truncate font-mono text-[9.5px]"
                      style={{ color: 'var(--sd-ink-muted)' }}
                    >
                      {d.orgLabel}
                      {params ? ` · ${params}` : ''}
                      {d.openWeights ? ' · Open' : isLimited ? ' · Limited' : ''}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {onAskAboutDrop && (
                    <button
                      type="button"
                      aria-label={`Ask Antigravity about ${d.model}`}
                      onClick={() => onAskAboutDrop(d, 'Epoch AI')}
                      className="p-1 opacity-65 transition hover:opacity-100"
                      title={`Ask Antigravity about ${d.model}`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 sd-text-positive" aria-hidden="true" />
                    </button>
                  )}
                  {href && (
                    <button
                      type="button"
                      aria-label={`Open link for ${d.model}`}
                      onClick={() => openExternal(href)}
                      className="shrink-0 p-1 opacity-65 transition hover:sd-text-accent hover:opacity-100"
                      title={`Open ${href}`}
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          orDrops.map((m) => {
            const color = getOrgColor(m.provider);
            const dateStr = m.createdAt ? m.createdAt.slice(5, 10) : '—';
            return (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 py-2.5"
                style={{ borderColor: 'var(--sd-rule-faint)' }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="w-9 shrink-0 font-mono text-[9.5px] tabular-nums"
                    style={{ color: 'var(--sd-ink-muted)' }}
                  >
                    {dateStr}
                  </span>
                  <span aria-hidden="true" className="h-3 w-0.5 shrink-0" style={{ backgroundColor: color }} />
                  <BrandLogo
                    src={getOrgLogos(m.provider).primary}
                    fallbackSrc={getOrgLogos(m.provider).fallback}
                    label={m.provider}
                    color={color}
                    size={18}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-semibold">{m.name}</div>
                    <div
                      className="truncate font-mono text-[9.5px]"
                      style={{ color: 'var(--sd-ink-muted)' }}
                    >
                      {m.provider} · {formatContext(m.contextLength)}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {onAskAboutDrop && (
                    <button
                      type="button"
                      aria-label={`Ask Antigravity about ${m.name}`}
                      onClick={() => onAskAboutDrop(m, 'OpenRouter')}
                      className="p-1 opacity-65 transition hover:opacity-100"
                      title={`Ask Antigravity about ${m.name}`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 sd-text-positive" aria-hidden="true" />
                    </button>
                  )}
                  <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums sd-text-accent">
                    {formatPrice(m.blendedPer1M)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
});

export default ModelDropsWidget;
