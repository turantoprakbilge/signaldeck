import React, { useMemo, useState } from 'react';
import { ScatterChart } from 'lucide-react';
import { getOrgStyle, formatContext, formatPrice } from '../lib/format';

export default function ParetoScatterWidget({ data }) {
  const [hovered, setHovered] = useState(null);
  const [onlyFrontier, setOnlyFrontier] = useState(false);

  const rawPoints = data?.points || [];
  const frontierSet = useMemo(() => new Set(data?.frontierIds || []), [data]);

  const points = useMemo(
    () => (onlyFrontier ? rawPoints.filter((p) => frontierSet.has(p.id)) : rawPoints),
    [rawPoints, onlyFrontier, frontierSet]
  );

  const W = 680;
  const H = 290;
  const PAD = { top: 20, right: 24, bottom: 40, left: 50 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const bounds = useMemo(() => {
    if (rawPoints.length === 0) {
      return { minLog: -1, maxLog: 1.5, minElo: 1380, maxElo: 1520 };
    }
    const logs = rawPoints.map((p) => Math.log10(Math.max(0.01, p.blendedPer1M)));
    const elos = rawPoints.map((p) => p.elo);
    return {
      minLog: Math.floor((Math.min(...logs) - 0.15) * 4) / 4,
      maxLog: Math.ceil((Math.max(...logs) + 0.15) * 4) / 4,
      minElo: Math.floor((Math.min(...elos) - 12) / 10) * 10,
      maxElo: Math.ceil((Math.max(...elos) + 12) / 10) * 10
    };
  }, [rawPoints]);

  const xScale = (cost) => {
    const l = Math.log10(Math.max(0.01, cost));
    return PAD.left + ((l - bounds.minLog) / Math.max(0.5, bounds.maxLog - bounds.minLog)) * innerW;
  };
  const yScale = (elo) => {
    return PAD.top + (1 - (elo - bounds.minElo) / Math.max(10, bounds.maxElo - bounds.minElo)) * innerH;
  };

  const frontierPath = useMemo(() => {
    const fp = rawPoints
      .filter((p) => frontierSet.has(p.id))
      .sort((a, b) => a.blendedPer1M - b.blendedPer1M);
    if (fp.length < 2) return '';
    return fp
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.blendedPer1M).toFixed(1)} ${yScale(p.elo).toFixed(1)}`)
      .join(' ');
  }, [rawPoints, frontierSet, bounds]);

  const xTicks = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50].filter((t) => {
    const l = Math.log10(t);
    return l >= bounds.minLog - 0.01 && l <= bounds.maxLog + 0.01;
  });

  const yStep = bounds.maxElo - bounds.minElo > 90 ? 25 : 15;
  const yTicks = [];
  for (let v = Math.ceil(bounds.minElo / yStep) * yStep; v <= bounds.maxElo; v += yStep) {
    yTicks.push(v);
  }

  return (
    <section className="mc-card mc-card-hover flex h-full flex-col rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/12 text-emerald-300">
            <ScatterChart className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[14px] font-bold text-white">Intelligence vs. Cost (Pareto Frontier)</h2>
            <p className="font-mono text-[10px] text-slate-400">
              LMArena Elo vs. OpenRouter blended $/1M tokens (3:1 in/out, log scale) · {rawPoints.length} matched
            </p>
          </div>
        </div>

        <button
          onClick={() => setOnlyFrontier((v) => !v)}
          className={`rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
            onlyFrontier
              ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
              : 'border-white/10 bg-obsidian-950/60 text-slate-400 hover:text-white'
          }`}
        >
          {onlyFrontier ? 'Frontier Only' : `Highlight Frontier (${frontierSet.size})`}
        </button>
      </div>

      <div className="relative mt-3 flex-1">
        {rawPoints.length === 0 ? (
          <div className="flex h-[240px] items-center justify-center text-[12px] text-slate-500">
            Waiting for matched LMArena & OpenRouter pricing data...
          </div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id="frontierGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="50%" stopColor="#22D3EE" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>

            {/* Gridlines */}
            {yTicks.map((t) => (
              <g key={`y-${t}`}>
                <line
                  x1={PAD.left}
                  y1={yScale(t)}
                  x2={W - PAD.right}
                  y2={yScale(t)}
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 4"
                />
                <text
                  x={PAD.left - 8}
                  y={yScale(t) + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[9.5px]"
                >
                  {t}
                </text>
              </g>
            ))}

            {xTicks.map((t) => (
              <g key={`x-${t}`}>
                <line
                  x1={xScale(t)}
                  y1={PAD.top}
                  x2={xScale(t)}
                  y2={H - PAD.bottom}
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3 4"
                />
                <text
                  x={xScale(t)}
                  y={H - PAD.bottom + 16}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[9.5px]"
                >
                  {t < 1 ? `$${t}` : `$${t}`}
                </text>
              </g>
            ))}

            <text
              x={PAD.left + innerW / 2}
              y={H - 6}
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[9.5px] uppercase tracking-wider"
            >
              Blended Cost ($ / 1M Tokens · Cheaper ← Left)
            </text>

            {/* Pareto Frontier curve */}
            {frontierPath && (
              <path
                d={frontierPath}
                fill="none"
                stroke="url(#frontierGrad)"
                strokeWidth="2.2"
                strokeDasharray="5 3"
                opacity="0.9"
              />
            )}

            {/* Scatter Points */}
            {points.map((p) => {
              const cx = xScale(p.blendedPer1M);
              const cy = yScale(p.elo);
              const isFrontier = frontierSet.has(p.id);
              const isHovered = hovered?.id === p.id;
              const st = getOrgStyle(p.org);
              return (
                <g
                  key={p.id}
                  onMouseEnter={() => setHovered(p)}
                  onMouseLeave={() => setHovered(null)}
                  className="cursor-pointer"
                >
                  {isFrontier && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 11 : 8}
                      fill={st.dot}
                      opacity={isHovered ? 0.35 : 0.16}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 6.5 : isFrontier ? 5 : 3.8}
                    fill={st.dot}
                    stroke={isFrontier ? '#FFFFFF' : 'rgba(9,11,16,0.9)'}
                    strokeWidth={isFrontier ? 1.5 : 1}
                    opacity={isFrontier || isHovered ? 1 : 0.72}
                  />
                  {isFrontier && (
                    <text
                      x={cx + 7}
                      y={cy - 6}
                      className="pointer-events-none fill-slate-200 font-mono text-[8.5px] font-semibold"
                    >
                      {p.lmModel.replace(/\s*\([^)]*\)/g, '').slice(0, 18)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}

        {/* Interactive Hover Tooltip */}
        {hovered && (
          <div className="pointer-events-none absolute right-2 top-2 z-10 w-60 rounded-xl border border-white/15 bg-obsidian-950/95 p-3 shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="text-[12px] font-bold leading-snug text-white">{hovered.lmModel}</div>
              {frontierSet.has(hovered.id) && (
                <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-emerald-300">
                  PARETO
                </span>
              )}
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-400">{hovered.orId}</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-white/[0.08] pt-2 font-mono text-[10.5px]">
              <div>
                <div className="text-[9px] uppercase text-slate-500">Elo (#{hovered.rank})</div>
                <div className="font-bold text-amber-300">{hovered.elo.toFixed(1)}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-slate-500">Blended / 1M</div>
                <div className="font-bold text-emerald-300">{formatPrice(hovered.blendedPer1M)}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-slate-500">In / Out</div>
                <div className="text-slate-200">
                  {formatPrice(hovered.inputPer1M)} / {formatPrice(hovered.outputPer1M)}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-slate-500">Context</div>
                <div className="text-cyan-300">{formatContext(hovered.contextLength)}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
