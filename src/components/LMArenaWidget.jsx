import React, { useMemo, useState } from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getOrgLogos } from '../lib/logos';
import { getOrgColor, openExternal } from '../lib/format';
import { CompactRowsSkeleton } from './SkeletonBlock';

const LMArenaWidget = React.memo(function LMArenaWidget({ data, loading = false, onAskAboutArenaModel }) {
  const [selectedOrg, setSelectedOrg] = useState('ALL');
  const [boardKey, setBoardKey] = useState('styleControl');

  const boards = data?.boards || {};
  const hasBothBoards = Boolean(boards.styleControl && boards.raw);
  const activeBoard =
    boards[boardKey] || boards.styleControl || boards.raw || data || null;
  const activeBoardLabel =
    activeBoard?.config === 'text' ? 'Raw Elo' : 'Style Ctrl';
  const models = activeBoard?.models || [];
  const snapshotDate = activeBoard?.snapshotDate || data?.snapshotDate || '—';
  const sourceUrl = data?.sourceUrl || 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset';

  const orgs = useMemo(() => {
    const counts = new Map();
    models.slice(0, 40).forEach((m) => {
      counts.set(m.orgLabel, (counts.get(m.orgLabel) || 0) + 1);
    });
    return ['ALL', ...Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k)];
  }, [models]);

  const effectiveOrg = orgs.includes(selectedOrg) ? selectedOrg : 'ALL';

  const rows = useMemo(() => {
    const filtered = effectiveOrg === 'ALL' ? models : models.filter((m) => m.orgLabel === effectiveOrg);
    return filtered.slice(0, 10);
  }, [models, effectiveOrg]);

  const minElo = rows.length ? Math.min(...rows.map((r) => r.rating)) - 15 : 1400;
  const maxElo = rows.length ? Math.max(...rows.map((r) => r.rating)) + 4 : 1560;
  const span = Math.max(10, maxElo - minElo);

  return (
    <section className="sd-editorial-card sd-contain-widget flex h-full min-w-0 flex-col overflow-hidden">
      {/* Header */}
      <div
        className="flex flex-col gap-2 border-b px-3 py-2.5 sm:px-3.5"
        style={{ borderColor: 'var(--sd-rule-soft)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.13em]">
              <span>Arena.ai Cross-Check</span>
              <button
                type="button"
                aria-label="Open official Arena.ai dataset on Hugging Face"
                onClick={() => openExternal(sourceUrl)}
                className="opacity-65 transition hover:sd-text-accent hover:opacity-100"
                title="Open official lmarena-ai/leaderboard-dataset on Hugging Face"
              >
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div
              className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em]"
              style={{ color: 'var(--sd-ink-muted)' }}
            >
              Official HF · {activeBoardLabel} · {snapshotDate}
            </div>
          </div>
          {hasBothBoards && (
            <div className="flex gap-1">
              {[
                { key: 'styleControl', label: 'Style Ctrl' },
                { key: 'raw', label: 'Raw Elo' }
              ].map((b) => (
                <button
                  key={b.key}
                  type="button"
                  aria-pressed={boardKey === b.key}
                  onClick={() => setBoardKey(b.key)}
                  className={`sd-press-chip px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] ${
                    boardKey === b.key
                      ? 'sd-chip-active'
                      : 'border opacity-80 hover:opacity-100'
                  }`}
                  style={boardKey === b.key ? undefined : { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
                  title={
                    b.key === 'styleControl'
                      ? 'Style-controlled Elo (adjusts for length & markdown formatting)'
                      : 'Unadjusted raw human preference Elo'
                  }
                >
                  {b.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {orgs.map((org) => (
            <button
              key={org}
              type="button"
              aria-pressed={effectiveOrg === org}
              onClick={() => setSelectedOrg(org)}
              className={`sd-press-chip px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] ${
                effectiveOrg === org
                  ? 'sd-chip-active'
                  : 'border opacity-75 hover:opacity-100'
              }`}
              style={effectiveOrg === org ? undefined : { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
            >
              {org}
            </button>
          ))}
        </div>
      </div>

      {/* Rows */}
      <div
        key={`${activeBoard?.config || 'sc'}-${effectiveOrg}`}
        className="sd-panel-fade flex-1 divide-y px-3 sm:px-3.5"
        style={{ borderColor: 'var(--sd-rule-faint)' }}
      >
        {loading && rows.length === 0 ? (
          <CompactRowsSkeleton rows={6} />
        ) : rows.length === 0 ? (
          <div className="py-10 text-center font-mono text-[11px]" style={{ color: 'var(--sd-ink-muted)' }}>
            No Arena.ai snapshot loaded yet.
          </div>
        ) : (
          rows.map((m) => {
            const pct = Math.max(8, Math.min(100, ((m.rating - minElo) / span) * 100));
            const color = getOrgColor(m.orgLabel);
            const d = m.deltaRating;
            const tip = [
              `#${m.rank} ${m.model} (${m.orgLabel})`,
              `${m.rating.toFixed(1)} Elo${m.ci !== null ? ` ±${m.ci}` : ''}`,
              m.votes ? `${m.votes.toLocaleString('en-US')} votes` : null,
              m.license || null
            ].filter(Boolean).join(' · ');
            return (
              <div
                key={`${activeBoard?.config || 'sc'}-${m.model}`}
                className="group flex items-center gap-2.5 py-2.5"
                style={{ borderColor: 'var(--sd-rule-faint)' }}
                title={tip}
              >
                <span
                  className={`w-5 shrink-0 font-mono text-[10px] font-bold tabular-nums ${
                    m.rank <= 3 ? 'sd-text-accent' : ''
                  }`}
                  style={m.rank <= 3 ? undefined : { color: 'var(--sd-ink-muted)' }}
                >
                  {String(m.rank).padStart(2, '0')}
                </span>
                <span aria-hidden="true" className="h-4 w-1 shrink-0" style={{ backgroundColor: color }} />
                <BrandLogo
                  src={getOrgLogos(m.orgLabel).primary}
                  fallbackSrc={getOrgLogos(m.orgLabel).fallback}
                  label={m.orgLabel}
                  color={color}
                  size={18}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[12.5px] font-semibold">{m.model}</span>
                    <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums">
                      {onAskAboutArenaModel && (
                        <button
                          type="button"
                          aria-label={`Ask Antigravity about ${m.model}`}
                          onClick={() => onAskAboutArenaModel({ ...m, boardLabel: activeBoardLabel, snapshotDate })}
                          className="p-0.5 opacity-65 transition hover:opacity-100 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                          title={`Ask Antigravity about ${m.model}`}
                        >
                          <MessageSquare className="h-3.5 w-3.5 sd-text-positive" aria-hidden="true" />
                        </button>
                      )}
                      {d !== null && d !== 0 ? (
                        <span
                          className={`text-[9.5px] font-semibold ${
                            d > 0 ? 'sd-text-positive' : 'sd-text-negative'
                          }`}
                        >
                          {d > 0 ? `+${d}` : d}
                        </span>
                      ) : m.ci !== null ? (
                        <span className="text-[9.5px]" style={{ color: 'var(--sd-ink-muted)' }}>
                          ±{m.ci}
                        </span>
                      ) : null}
                      <span className="font-bold">{m.rating.toFixed(1)}</span>
                    </div>
                  </div>
                  <div
                    className="mt-1.5 h-[3.5px] w-full overflow-hidden"
                    style={{ backgroundColor: 'var(--sd-rule-faint)' }}
                  >
                    <div
                      className="sd-bar-fill h-full w-full"
                      style={{ transform: `scaleX(${Math.max(0.02, pct / 100)})`, backgroundColor: color }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
});

export default LMArenaWidget;
