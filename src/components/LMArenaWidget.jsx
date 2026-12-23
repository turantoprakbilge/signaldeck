import React, { useMemo, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getOrgLogos } from '../lib/logos';
import { getOrgColor } from '../lib/format';

const LMArenaWidget = React.memo(function LMArenaWidget({ data, onAskAboutArenaModel }) {
  const [selectedOrg, setSelectedOrg] = useState('ALL');
  const models = data?.models || [];

  const orgs = useMemo(() => {
    const counts = new Map();
    models.slice(0, 40).forEach((m) => {
      counts.set(m.orgLabel, (counts.get(m.orgLabel) || 0) + 1);
    });
    return ['ALL', ...Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k)];
  }, [models]);

  const rows = useMemo(() => {
    const filtered = selectedOrg === 'ALL' ? models : models.filter((m) => m.orgLabel === selectedOrg);
    return filtered.slice(0, 8);
  }, [models, selectedOrg]);

  const minElo = rows.length ? Math.min(...rows.map((r) => r.rating)) - 15 : 1400;
  const maxElo = rows.length ? Math.max(...rows.map((r) => r.rating)) + 4 : 1560;
  const span = Math.max(10, maxElo - minElo);

  return (
    <section
      className="sd-contain-widget flex h-full flex-col border"
      style={{
        borderColor: 'var(--sd-rule)',
        backgroundColor: 'var(--sd-surface)'
      }}
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--sd-rule-soft)' }}
      >
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.15em]">
            LMArena Cross-Check
          </div>
          <div
            className="font-mono text-[9px] uppercase tracking-[0.1em]"
            style={{ color: 'var(--sd-ink-muted)' }}
          >
            Human Preference Elo · {data?.snapshotDate || '—'}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {orgs.map((org) => (
            <button
              key={org}
              onClick={() => setSelectedOrg(org)}
              className={`px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] transition ${
                selectedOrg === org
                  ? 'bg-[#151412] text-[#F4F1EA]'
                  : 'border opacity-70 hover:opacity-100'
              }`}
              style={selectedOrg === org ? undefined : { borderColor: 'var(--sd-rule-soft)' }}
            >
              {org}
            </button>
          ))}
        </div>
      </div>

      {/* Rows */}
      <div className="flex-1 divide-y px-3.5" style={{ borderColor: 'var(--sd-rule-faint)' }}>
        {rows.length === 0 ? (
          <div className="py-8 text-center font-mono text-[11px]" style={{ color: 'var(--sd-ink-muted)' }}>
            No LMArena snapshot loaded.
          </div>
        ) : (
          rows.map((m) => {
            const pct = Math.max(8, Math.min(100, ((m.rating - minElo) / span) * 100));
            const color = getOrgColor(m.orgLabel);
            const d = m.deltaRating;
            return (
              <div
                key={m.model}
                className="group flex items-center gap-2.5 py-2"
                style={{ borderColor: 'var(--sd-rule-faint)' }}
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
                          onClick={() => onAskAboutArenaModel(m)}
                          className="p-0.5 opacity-0 transition hover:text-[#10B981] group-hover:opacity-80"
                          title={`Ask Antigravity about ${m.model}`}
                        >
                          <MessageSquare className="h-3 w-3 text-[#10B981]" />
                        </button>
                      )}
                      {d !== null && d !== 0 && (
                        <span
                          className={`text-[9px] font-semibold ${
                            d > 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                          }`}
                        >
                          {d > 0 ? `+${d}` : d}
                        </span>
                      )}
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
