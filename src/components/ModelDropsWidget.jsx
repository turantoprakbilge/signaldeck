import React, { useMemo, useState } from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getOrgLogos } from '../lib/logos';
import { formatContext, formatPrice, formatParams, getOrgColor, openExternal } from '../lib/format';

const ModelDropsWidget = React.memo(function ModelDropsWidget({ epoch, openrouter, onAskAboutDrop }) {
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

  return (
    <section
      className="sd-contain-widget flex h-full min-w-0 flex-col overflow-hidden border"
      style={{
        borderColor: 'var(--sd-rule)',
        backgroundColor: 'var(--sd-surface)'
      }}
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-2 sm:px-3.5 sm:py-2.5"
        style={{ borderColor: 'var(--sd-rule-soft)' }}
      >
        <div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em]">
            <span>Release Ledger</span>
            <button
              onClick={() => openExternal(sourceUrl)}
              className="opacity-55 transition hover:text-[#FF4D1C] hover:opacity-100"
              title={`Open ${tab === 'epoch' ? 'Epoch AI' : 'OpenRouter'} source`}
            >
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          <div
            className="font-mono text-[9px] uppercase tracking-[0.1em]"
            style={{ color: 'var(--sd-ink-muted)' }}
          >
            {subtitle}
          </div>
        </div>
        <div className="flex gap-1">
          {['epoch', 'openrouter'].map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] transition ${
                tab === k ? 'bg-[#151412] text-[#F4F1EA]' : 'border opacity-70 hover:opacity-100'
              }`}
              style={tab === k ? undefined : { borderColor: 'var(--sd-rule-soft)' }}
            >
              {k === 'epoch' ? 'EPOCH AI' : 'OPENROUTER'}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Rows */}
      <div className="flex-1 divide-y px-2.5 sm:px-3.5" style={{ borderColor: 'var(--sd-rule-faint)' }}>
        {tab === 'epoch' ? (
          epochDrops.map((d) => {
            const color = getOrgColor(d.orgLabel);
            const params = formatParams(d.parameters);
            const href = safeFirstUrl(d.link);
            const isLimited = /limited/i.test(d.accessibility || '');
            return (
              <div
                key={`${d.publicationDate}-${d.model}`}
                className="flex items-center justify-between gap-2 py-2"
                style={{ borderColor: 'var(--sd-rule-faint)' }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="shrink-0 font-mono text-[9px] tabular-nums"
                    style={{ color: 'var(--sd-ink-muted)' }}
                  >
                    {d.publicationDate.slice(5)}
                  </span>
                  <span className="h-2.5 w-0.5 shrink-0" style={{ backgroundColor: color }} />
                  <BrandLogo
                    src={getOrgLogos(d.orgLabel).primary}
                    fallbackSrc={getOrgLogos(d.orgLabel).fallback}
                    label={d.orgLabel}
                    color={color}
                    size={16}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold">{d.model}</div>
                    <div
                      className="truncate font-mono text-[9px]"
                      style={{ color: 'var(--sd-ink-muted)' }}
                    >
                      {d.orgLabel}
                      {params ? ` · ${params}` : ''}
                      {d.openWeights ? ' · OPEN' : isLimited ? ' · LIMITED' : ''}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {onAskAboutDrop && (
                    <button
                      onClick={() => onAskAboutDrop(d, 'Epoch AI')}
                      className="p-1 opacity-50 transition hover:opacity-100"
                      title={`Ask Antigravity about ${d.model}`}
                    >
                      <MessageSquare className="h-3 w-3 text-[#10B981]" />
                    </button>
                  )}
                  {href && (
                    <button
                      onClick={() => openExternal(href)}
                      className="shrink-0 p-1 opacity-55 transition hover:text-[#FF4D1C] hover:opacity-100"
                      title={`Open ${href}`}
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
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
                className="flex items-center justify-between gap-2 py-2"
                style={{ borderColor: 'var(--sd-rule-faint)' }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="shrink-0 font-mono text-[9px] tabular-nums"
                    style={{ color: 'var(--sd-ink-muted)' }}
                  >
                    {dateStr}
                  </span>
                  <span className="h-2.5 w-0.5 shrink-0" style={{ backgroundColor: color }} />
                  <BrandLogo
                    src={getOrgLogos(m.provider).primary}
                    fallbackSrc={getOrgLogos(m.provider).fallback}
                    label={m.provider}
                    color={color}
                    size={16}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold">{m.name}</div>
                    <div
                      className="truncate font-mono text-[9px]"
                      style={{ color: 'var(--sd-ink-muted)' }}
                    >
                      {m.provider} · {formatContext(m.contextLength)}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {onAskAboutDrop && (
                    <button
                      onClick={() => onAskAboutDrop(m, 'OpenRouter')}
                      className="p-1 opacity-50 transition hover:opacity-100"
                      title={`Ask Antigravity about ${m.name}`}
                    >
                      <MessageSquare className="h-3 w-3 text-[#10B981]" />
                    </button>
                  )}
                  <span className="shrink-0 font-mono text-[9.5px] font-semibold tabular-nums text-[#FF4D1C]">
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
