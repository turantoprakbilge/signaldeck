import React, { useMemo, useState } from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getOrgLogos } from '../lib/logos';
import { getOrgColor, openExternal } from '../lib/format';

const LMArenaWidget = React.memo(function LMArenaWidget({ data, onAskAboutArenaModel }) {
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
    <section
      className="sd-contain-widget flex h-full min-w-0 flex-col overflow-hidden border"
      style={{
        borderColor: 'var(--sd-rule)',
        backgroundColor: 'var(--sd-surface)'
      }}
    >
      {/* Header */}
      <div
        className="flex flex-col gap-2 border-b px-2.5 py-2 sm:px-3.5 sm:py-2.5"
        style={{ borderColor: 'var(--sd-rule-soft)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em]">
              <span>Arena.ai Cross-Check</span>
              <button
                onClick={() => openExternal(sourceUrl)}
                className="opacity-55 transition hover:text-[#FF4D1C] hover:opacity-100"
                title="Open official lmarena-ai/leaderboard-dataset on Hugging Face"
              >
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
            <div
              className="font-mono text-[9px] uppercase tracking-[0.1em]"
              style={{ color: 'var(--sd-ink-muted)' }}
            >
              Official HF · {activeBoardLabel} · {snapshotDate}
            </div>
          </div>
          {hasBothBoards && (
            <div className="flex gap-1">
              {[
                { key: 'styleControl', label: 'STYLE CTRL' },
                { key: 'raw', label: 'RAW ELO' }
              ].map((b) => (
                <button
                  key={b.key}
                  onClick={() => setBoardKey(b.key)}
                  className={`px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] transition ${
                    boardKey === b.key
                      ? 'bg-[#151412] text-[#F4F1EA]'
                      : 'border opacity-70 hover:opacity-100'
                  }`}
                  style={boardKey === b.key ? undefined : { borderColor: 'var(--sd-rule-soft)' }}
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
              onClick={() => setSelectedOrg(org)}
              className={`px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] transition ${
                effectiveOrg === org
                  ? 'bg-[#151412] text-[#F4F1EA]'
                  : 'border opacity-70 hover:opacity-100'
              }`}
              style={effectiveOrg === org ? undefined : { borderColor: 'var(--sd-rule-soft)' }}
            >
              {org}
            </button>
          ))}
        </div>
      </div>

      {/* Rows */}
      <div className="flex-1 divide-y px-2.5 sm:px-3.5" style={{ borderColor: 'var(--sd-rule-faint)' }}>
        {rows.length === 0 ? (
          <div className="py-8 text-center font-mono text-[11px]" style={{ color: 'var(--sd-ink-muted)' }}>
            No Arena.ai snapshot loaded.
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
                className="group flex items-center gap-2.5 py-2"
                style={{ borderColor: 'var(--sd-rule-faint)' }}
                title={tip}
              >
                <span
                  className="w-5 shrink-0 font-mono text-[10px] font-bold tabular-nums"
                  style={{ color: m.rank <= 3 ? '#FF4D1C' : 'var(--sd-ink-muted)' }}
                >
                  {String(m.rank).padStart(2, '0')}
                </span>
                <span className="h-3.5 w-1 shrink-0" style={{ backgroundColor: color }} />
                <BrandLogo
                  src={getOrgLogos(m.orgLabel).primary}
                  fallbackSrc={getOrgLogos(m.orgLabel).fallback}
                  label={m.orgLabel}
                  color={color}
                  size={17}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[12px] font-semibold">{m.model}</span>
                    <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums">
                      {onAskAboutArenaModel && (
                        <button
                          onClick={() => onAskAboutArenaModel({ ...m, boardLabel: activeBoardLabel, snapshotDate })}
                          className="p-0.5 opacity-0 transition hover:text-[#10B981] group-hover:opacity-80"
                          title={`Ask Antigravity about ${m.model}`}
                        >
                          <MessageSquare className="h-3 w-3 text-[#10B981]" />
                        </button>
                      )}
                      {d !== null && d !== 0 ? (
                        <span
                          className={`text-[9px] font-semibold ${
                            d > 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                          }`}
                        >
                          {d > 0 ? `+${d}` : d}
                        </span>
                      ) : m.ci !== null ? (
                        <span className="text-[9px]" style={{ color: 'var(--sd-ink-muted)' }}>
                          ±{m.ci}
                        </span>
                      ) : null}
                      <span className="font-bold">{m.rating.toFixed(1)}</span>
                    </div>
                  </div>
                  <div
                    className="mt-1 h-[3px] w-full overflow-hidden"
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
