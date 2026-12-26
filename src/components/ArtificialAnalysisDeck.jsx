import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Gauge,
  Radar,
  ScatterChart,
  Zap,
  DollarSign,
  Clock,
  Brain,
  Award,
  MessageSquare
} from 'lucide-react';
import BrandLogo from './BrandLogo';
import CollapsePanel from './CollapsePanel';
import { HardwareDeckSkeleton } from './SkeletonBlock';
import { getOrgLogos } from '../lib/logos';
import {
  formatContext,
  formatLatency,
  formatPrice,
  formatSpeed,
  getOrgColor
} from '../lib/format';

const MODES = [
  { id: 'matrix', label: 'MATRIX', icon: Gauge },
  { id: 'radar', label: 'RADAR', icon: Radar },
  { id: 'frontier', label: 'FRONTIER MAP', icon: ScatterChart }
];

const SORT_OPTIONS = [
  { id: 'intelligence', label: 'INTELLIGENCE', icon: Brain, unit: 'IQ' },
  { id: 'speed', label: 'SPEED', icon: Zap, unit: 'TOK/S' },
  { id: 'cost', label: 'LOW COST', icon: DollarSign, unit: '$/1M' },
  { id: 'latency', label: 'LATENCY', icon: Clock, unit: 'TTFT' },
  { id: 'value', label: 'VALUE', icon: Award, unit: 'VAL' }
];

function getMetricValue(m, sortKey) {
  switch (sortKey) {
    case 'speed':
      return m.outputSpeed;
    case 'cost':
      return m.blendedPrice;
    case 'latency':
      return m.ttft;
    case 'value':
      return m.valueScore;
    case 'intelligence':
    default:
      return m.intelligenceIndex;
  }
}

function formatMetricDisplay(m, sortKey) {
  switch (sortKey) {
    case 'speed':
      return m.outputSpeed !== null ? `${formatSpeed(m.outputSpeed)}` : '—';
    case 'cost':
      return formatPrice(m.blendedPrice);
    case 'latency':
      return formatLatency(m.ttft);
    case 'value':
      return m.valueScore !== null ? m.valueScore.toFixed(1) : '—';
    case 'intelligence':
    default:
      return m.intelligenceIndex.toFixed(1);
  }
}

function formatMetricUnit(sortKey) {
  return SORT_OPTIONS.find((s) => s.id === sortKey)?.unit || 'IQ';
}

/* -------------------------------------------------------------------------- */
/*  Sub-view: 5-Axis SVG Pentagon Radar Compare                               */
/* -------------------------------------------------------------------------- */
function RadarCompareView({ candidates }) {
  // Default select top 3 distinct creators
  const defaultIds = useMemo(() => {
    const seen = new Set();
    const picks = [];
    for (const m of candidates) {
      if (!seen.has(m.orgLabel)) {
        seen.add(m.orgLabel);
        picks.push(m.id);
      }
      if (picks.length >= 3) break;
    }
    return picks;
  }, [candidates]);

  const [selectedIds, setSelectedIds] = useState(defaultIds);
  const activeIds = selectedIds.length > 0 ? selectedIds : defaultIds;

  const activeModels = useMemo(
    () => activeIds.map((id) => candidates.find((c) => c.id === id)).filter(Boolean).slice(0, 4),
    [activeIds, candidates]
  );

  const toggleModel = (id) => {
    setSelectedIds((prev) => {
      const base = prev.length > 0 ? prev : defaultIds;
      if (base.includes(id)) {
        return base.length > 1 ? base.filter((x) => x !== id) : base;
      }
      if (base.length >= 4) return [...base.slice(1), id];
      return [...base, id];
    });
  };

  // Compute normalization bounds from full candidate pool
  const axes = useMemo(() => {
    const iqs = candidates.map((m) => m.intelligenceIndex).filter((v) => v > 0);
    const spds = candidates.map((m) => m.outputSpeed).filter((v) => v > 0);
    const prices = candidates.map((m) => m.blendedPrice).filter((v) => v > 0);
    const ttfts = candidates.map((m) => m.ttft).filter((v) => v > 0);
    const codings = candidates
      .map((m) => m.subScores?.frontierCode ?? m.omniscience)
      .filter((v) => typeof v === 'number' && v > 0);

    const minIq = iqs.length ? Math.min(...iqs) - 4 : 30;
    const maxIq = iqs.length ? Math.max(...iqs) : 65;
    const maxSpd = spds.length ? Math.max(...spds) : 250;
    const minLogP = prices.length ? Math.log10(Math.min(...prices)) : -1;
    const maxLogP = prices.length ? Math.log10(Math.max(...prices)) : 2;
    const minLogT = ttfts.length ? Math.log10(Math.min(...ttfts)) : 0;
    const maxLogT = ttfts.length ? Math.log10(Math.max(...ttfts)) : 2.6;
    const minC = codings.length ? Math.min(...codings) - 5 : 20;
    const maxC = codings.length ? Math.max(...codings) : 80;

    const clamp = (v) => Math.max(8, Math.min(100, v));

    return [
      {
        key: 'intelligence',
        label: 'INTELLIGENCE',
        raw: (m) => `${m.intelligenceIndex.toFixed(1)}`,
        norm: (m) => clamp(((m.intelligenceIndex - minIq) / Math.max(1, maxIq - minIq)) * 90 + 10)
      },
      {
        key: 'speed',
        label: 'SPEED',
        raw: (m) => (m.outputSpeed !== null ? `${formatSpeed(m.outputSpeed)} t/s` : '—'),
        norm: (m) => (m.outputSpeed ? clamp((m.outputSpeed / maxSpd) * 95 + 5) : 10)
      },
      {
        key: 'cost',
        label: 'COST EFF.',
        raw: (m) => formatPrice(m.blendedPrice),
        norm: (m) =>
          m.blendedPrice && m.blendedPrice > 0
            ? clamp(((maxLogP - Math.log10(m.blendedPrice)) / Math.max(0.1, maxLogP - minLogP)) * 88 + 12)
            : 12
      },
      {
        key: 'latency',
        label: 'RESPONSE',
        raw: (m) => formatLatency(m.ttft),
        norm: (m) =>
          m.ttft && m.ttft > 0
            ? clamp(((maxLogT - Math.log10(m.ttft)) / Math.max(0.1, maxLogT - minLogT)) * 88 + 12)
            : 12
      },
      {
        key: 'coding',
        label: 'CODE/OMNI',
        raw: (m) =>
          m.subScores?.frontierCode !== null && m.subScores?.frontierCode !== undefined
            ? `${m.subScores.frontierCode}%`
            : m.omniscience !== null
            ? `${m.omniscience}`
            : '—',
        norm: (m) => {
          const val = m.subScores?.frontierCode ?? m.omniscience;
          return typeof val === 'number'
            ? clamp(((val - minC) / Math.max(1, maxC - minC)) * 88 + 12)
            : 15;
        }
      }
    ];
  }, [candidates]);

  const cx = 190;
  const cy = 152;
  const radius = 104;
  const angleFor = (idx) => -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
  const pointAt = (idx, pct) => {
    const a = angleFor(idx);
    const rr = (pct / 100) * radius;
    return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
  };

  const staticRadarGrid = useMemo(
    () => (
      <>
        {/* Concentric Pentagons */}
        {[25, 50, 75, 100].map((lvl) => (
          <polygon
            key={lvl}
            points={axes.map((_, i) => pointAt(i, lvl).join(',')).join(' ')}
            fill="none"
            stroke="#2E2C28"
            strokeWidth={lvl === 100 ? 1.2 : 0.8}
            strokeDasharray={lvl === 50 ? '3 3' : undefined}
          />
        ))}
        {/* Spokes & Axis Labels */}
        {axes.map((ax, i) => {
          const [x2, y2] = pointAt(i, 100);
          const [lx, ly] = pointAt(i, 122);
          return (
            <g key={ax.key}>
              <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="#2A2825" strokeWidth="1" />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#A39E93"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                letterSpacing="0.08em"
              >
                {ax.label}
              </text>
            </g>
          );
        })}
      </>
    ),
    [axes]
  );

  return (
    <div className="space-y-4">
      {/* Selector Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 font-mono text-[9.5px] uppercase tracking-[0.11em] text-[#A39E93]">
          Compare (up to 4):
        </span>
        {candidates.slice(0, 10).map((m) => {
          const on = activeIds.includes(m.id);
          const color = getOrgColor(m.orgLabel, m.creatorColor);
          const logos = getOrgLogos(m.orgLabel, m.creatorLogo);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggleModel(m.id)}
              className={`sd-press-chip flex items-center gap-1.5 border px-2 py-1 font-mono text-[9.5px] transition-colors ${
                on
                  ? 'border-[#F4F1EA] bg-[#242320] text-[#F4F1EA]'
                  : 'border-[#2E2C28] bg-[#141413] text-[#9E988C] hover:border-[#59544B] hover:text-[#F4F1EA]'
              }`}
            >
              <BrandLogo
                src={logos.primary}
                fallbackSrc={logos.fallback}
                label={m.orgLabel}
                color={color}
                size={14}
              />
              <span className="max-w-[130px] truncate">{m.shortName}</span>
            </button>
          );
        })}
      </div>

      {/* Chart + Spec Table */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="hw-well flex min-w-0 items-center justify-center overflow-hidden p-2 lg:col-span-6">
          <svg
            viewBox="0 0 380 304"
            role="img"
            aria-label={`5-axis benchmark radar comparing ${activeModels.map((m) => m.shortName).join(', ')}`}
            className="h-[240px] w-full max-w-[380px] sm:h-[280px]"
          >
            {staticRadarGrid}

            {/* Model Polygons */}
            {activeModels.map((m) => {
              const color = getOrgColor(m.orgLabel, m.creatorColor);
              const pts = axes.map((ax, i) => pointAt(i, ax.norm(m)).join(',')).join(' ');
              return (
                <g key={m.id}>
                  <polygon
                    points={pts}
                    fill={color}
                    fillOpacity="0.16"
                    stroke={color}
                    strokeWidth="2"
                  />
                  {axes.map((ax, i) => {
                    const [px, py] = pointAt(i, ax.norm(m));
                    return (
                      <circle
                        key={`${m.id}-${ax.key}`}
                        cx={px}
                        cy={py}
                        r="3"
                        fill="#0C0C0B"
                        stroke={color}
                        strokeWidth="1.8"
                      />
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Side-by-side Matrix */}
        <div className="hw-well min-w-0 overflow-x-auto p-2.5 sm:p-3 lg:col-span-6">
          <table className="w-full border-collapse font-mono text-[10.5px]">
            <thead>
              <tr className="border-b border-[#2E2C28] text-left text-[9px] uppercase tracking-[0.1em] text-[#8E897E]">
                <th className="pb-2 pr-2">METRIC</th>
                {activeModels.map((m) => {
                  const logos = getOrgLogos(m.orgLabel, m.creatorLogo);
                  return (
                    <th key={m.id} className="pb-2 px-1.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <BrandLogo
                          src={logos.primary}
                          fallbackSrc={logos.fallback}
                          label={m.orgLabel}
                          color={getOrgColor(m.orgLabel, m.creatorColor)}
                          size={14}
                        />
                        <span className="max-w-[78px] truncate text-[#F4F1EA]">
                          {m.shortName.split('(')[0].trim()}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#22211E]">
              {axes.map((ax) => {
                const best = Math.max(...activeModels.map((m) => ax.norm(m)));
                return (
                  <tr key={ax.key}>
                    <td className="py-2.5 pr-2 text-[9px] tracking-[0.1em] text-[#9E988C]">
                      {ax.label}
                    </td>
                    {activeModels.map((m) => {
                      const isWinner = activeModels.length > 1 && ax.norm(m) === best;
                      return (
                        <td
                          key={m.id}
                          className={`py-2.5 px-1.5 text-right tabular-nums ${
                            isWinner ? 'font-bold text-[#F4F1EA]' : 'text-[#A39E93]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1">
                            {isWinner && <span className="h-1.5 w-1.5 rounded-full bg-[#FF4D1C]" />}
                            {ax.raw(m)}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              <tr>
                <td className="py-2.5 pr-2 text-[9px] tracking-[0.1em] text-[#9E988C]">CONTEXT</td>
                {activeModels.map((m) => (
                  <td key={m.id} className="py-2.5 px-1.5 text-right tabular-nums text-[#A39E93]">
                    {formatContext(m.contextWindow)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-2 text-[9px] tracking-[0.1em] text-[#9E988C]">$/TASK</td>
                {activeModels.map((m) => (
                  <td key={m.id} className="py-2.5 px-1.5 text-right tabular-nums text-[#A39E93]">
                    {m.costPerTask !== null ? `$${m.costPerTask.toFixed(2)}` : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sub-view: 3-Variable Pareto Frontier Bubble Map                           */
/* -------------------------------------------------------------------------- */
function FrontierMapView({ scatterModels }) {
  const [xMode, setXMode] = useState('cost'); // 'cost' | 'speed'
  const [lockedId, setLockedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);

  const pts = useMemo(() => {
    return scatterModels.filter((m) =>
      xMode === 'cost'
        ? typeof m.blendedPrice === 'number' && m.blendedPrice > 0
        : typeof m.outputSpeed === 'number' && m.outputSpeed > 0
    );
  }, [scatterModels, xMode]);

  const W = 680;
  const H = 290;
  const pad = { top: 20, right: 26, bottom: 38, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const { mapX, mapY, xTicks, yTicks, frontierLine, radiusFor } = useMemo(() => {
    if (pts.length === 0) {
      return { mapX: () => 0, mapY: () => 0, xTicks: [], yTicks: [], frontierLine: '', radiusFor: () => 5 };
    }
    const yVals = pts.map((p) => p.intelligenceIndex);
    const yMin = Math.floor(Math.min(...yVals) - 3);
    const yMax = Math.ceil(Math.max(...yVals) + 2);
    const mY = (v) => pad.top + ((yMax - v) / Math.max(1, yMax - yMin)) * plotH;

    const yt = [];
    for (let i = 0; i <= 4; i++) {
      yt.push(Math.round(yMin + (i / 4) * (yMax - yMin)));
    }

    let mX;
    let xt = [];
    if (xMode === 'cost') {
      const logVals = pts.map((p) => Math.log10(p.blendedPrice));
      const lxMin = Math.min(...logVals) - 0.15;
      const lxMax = Math.max(...logVals) + 0.15;
      mX = (p) => pad.left + ((Math.log10(p.blendedPrice) - lxMin) / Math.max(0.1, lxMax - lxMin)) * plotW;
      xt = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 40]
        .filter((v) => Math.log10(v) >= lxMin && Math.log10(v) <= lxMax)
        .map((v) => ({
          label: formatPrice(v),
          x: pad.left + ((Math.log10(v) - lxMin) / Math.max(0.1, lxMax - lxMin)) * plotW
        }));
    } else {
      const spds = pts.map((p) => p.outputSpeed);
      const sxMin = Math.max(0, Math.min(...spds) - 15);
      const sxMax = Math.max(...spds) + 20;
      mX = (p) => pad.left + ((p.outputSpeed - sxMin) / Math.max(10, sxMax - sxMin)) * plotW;
      for (let i = 0; i <= 4; i++) {
        const val = Math.round(sxMin + (i / 4) * (sxMax - sxMin));
        xt.push({
          label: `${val}`,
          x: pad.left + ((val - sxMin) / Math.max(10, sxMax - sxMin)) * plotW
        });
      }
    }

    const frontierPts = pts
      .filter((p) => (xMode === 'cost' ? p.isParetoCost : p.isParetoSpeed))
      .sort((a, b) =>
        xMode === 'cost' ? a.blendedPrice - b.blendedPrice : b.outputSpeed - a.outputSpeed
      );
    const line = frontierPts.map((p) => `${mX(p).toFixed(1)},${mY(p.intelligenceIndex).toFixed(1)}`).join(' ');

    const rFor = (p) => {
      if (p.contextWindow >= 1_000_000) return 9;
      if (p.contextWindow >= 400_000) return 7;
      if (p.contextWindow >= 128_000) return 5.5;
      return 4.5;
    };

    return { mapX: mX, mapY: mY, xTicks: xt, yTicks: yt, frontierLine: line, radiusFor: rFor };
  }, [pts, xMode]);

  const activeModel =
    pts.find((p) => p.id === (hoveredId || lockedId)) ||
    pts.find((p) => (xMode === 'cost' ? p.isParetoCost : p.isParetoSpeed)) ||
    pts[0];
  const activeLogos = useMemo(
    () => (activeModel ? getOrgLogos(activeModel.orgLabel, activeModel.creatorLogo) : null),
    [activeModel?.orgLabel, activeModel?.creatorLogo]
  );

  const staticGrid = useMemo(
    () => (
      <>
        {yTicks.map((val) => {
          const y = mapY(val);
          return (
            <g key={`y-${val}`}>
              <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="#23221F" strokeDasharray="3 4" />
              <text
                x={pad.left - 8}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                fill="#A39E93"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {val}
              </text>
            </g>
          );
        })}
        {xTicks.map((tk, i) => (
          <g key={`x-${i}`}>
            <line x1={tk.x} y1={pad.top} x2={tk.x} y2={H - pad.bottom} stroke="#1D1C1A" />
            <text
              x={tk.x}
              y={H - pad.bottom + 14}
              textAnchor="middle"
              fill="#A39E93"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              {tk.label}
            </text>
          </g>
        ))}
        <text
          x={pad.left + plotW / 2}
          y={H - 6}
          textAnchor="middle"
          fill="#B5B0A5"
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          letterSpacing="0.08em"
        >
          {xMode === 'cost'
            ? 'BLENDED COST PER 1M TOKENS (USD, LOG SCALE — LEFT IS CHEAPER)'
            : 'OUTPUT SPEED (TOKENS / SECOND — RIGHT IS FASTER)'}
        </text>
        {frontierLine && (
          <polyline
            points={frontierLine}
            fill="none"
            stroke="#FF4D1C"
            strokeWidth="1.8"
            strokeDasharray="4 3"
            opacity="0.9"
          />
        )}
      </>
    ),
    [yTicks, xTicks, mapY, frontierLine, xMode]
  );

  const staticBubbles = useMemo(
    () =>
      pts.map((p) => {
        const x = mapX(p);
        const y = mapY(p.intelligenceIndex);
        const r = radiusFor(p);
        const color = getOrgColor(p.orgLabel, p.creatorColor);
        const isFrontier = xMode === 'cost' ? p.isParetoCost : p.isParetoSpeed;
        return (
          <g
            key={p.id}
            className="cursor-pointer"
            onMouseEnter={() => setHoveredId(p.id)}
            onMouseLeave={() => setHoveredId(null)}
            onClick={() => setLockedId((cur) => (cur === p.id ? null : p.id))}
          >
            <circle
              cx={x}
              cy={y}
              r={r}
              fill={color}
              fillOpacity={isFrontier ? 0.9 : 0.45}
              stroke={isFrontier ? '#F4F1EA' : '#0C0C0B'}
              strokeWidth={isFrontier ? 1.4 : 0.8}
            />
            {isFrontier && (
              <text
                x={x}
                y={y - r - 5}
                textAnchor="middle"
                fill="#F4F1EA"
                fontSize="8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {p.shortName.split('(')[0].trim().slice(0, 14)}
              </text>
            )}
          </g>
        );
      }),
    [pts, mapX, mapY, radiusFor, xMode]
  );

  return (
    <div className="space-y-3">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#9E988C]">
            X-AXIS:
          </span>
          <button
            type="button"
            aria-pressed={xMode === 'cost'}
            onClick={() => setXMode('cost')}
            className={`px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] ${
              xMode === 'cost' ? 'hw-key-active' : 'hw-key'
            }`}
          >
            COST ($/1M LOG)
          </button>
          <button
            type="button"
            aria-pressed={xMode === 'speed'}
            onClick={() => setXMode('speed')}
            className={`px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] ${
              xMode === 'speed' ? 'hw-key-active' : 'hw-key'
            }`}
          >
            SPEED (TOK/S)
          </button>
        </div>
        <div className="flex items-center gap-3 font-mono text-[9px] uppercase tracking-[0.1em] text-[#9E988C]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-[2px] w-4 bg-[#FF4D1C]" />
            PARETO FRONTIER
          </span>
          <span>SIZE = CONTEXT</span>
        </div>
      </div>

      {/* SVG Stage */}
      <div className="hw-well min-w-0 overflow-hidden p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Pareto frontier scatter map plotting intelligence index versus ${xMode}`}
          className="h-[210px] w-full sm:h-[260px]"
        >
          {staticGrid}

          {/* Crosshair Reticle for Active Model */}
          {activeModel && (
            <g pointerEvents="none" opacity="0.55">
              <line
                x1={mapX(activeModel)}
                y1={pad.top}
                x2={mapX(activeModel)}
                y2={H - pad.bottom}
                stroke="#FF4D1C"
                strokeWidth="0.9"
                strokeDasharray="2 3"
              />
              <line
                x1={pad.left}
                y1={mapY(activeModel.intelligenceIndex)}
                x2={W - pad.right}
                y2={mapY(activeModel.intelligenceIndex)}
                stroke="#FF4D1C"
                strokeWidth="0.9"
                strokeDasharray="2 3"
              />
            </g>
          )}

          {staticBubbles}

          {activeModel && (
            <circle
              cx={mapX(activeModel)}
              cy={mapY(activeModel.intelligenceIndex)}
              r={radiusFor(activeModel) + 5}
              fill="none"
              stroke="#FF4D1C"
              strokeWidth="1.5"
              pointerEvents="none"
            />
          )}
        </svg>
      </div>

      {/* Target Telemetry Readout Strip */}
      {activeModel && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#2E2C28] bg-[#1A1917] px-3 py-2 font-mono text-[10.5px]">
          <div className="flex items-center gap-2">
            <BrandLogo
              src={activeLogos.primary}
              fallbackSrc={activeLogos.fallback}
              label={activeModel.orgLabel}
              color={getOrgColor(activeModel.orgLabel, activeModel.creatorColor)}
              size={20}
            />
            <span className="font-sans text-[12.5px] font-bold text-[#F4F1EA]">
              {activeModel.shortName}
            </span>
            <span className="text-[9.5px] uppercase text-[#8E897E]">{activeModel.creator}</span>
            {(xMode === 'cost' ? activeModel.isParetoCost : activeModel.isParetoSpeed) && (
              <span className="bg-[#FF4D1C] px-1.5 py-0.5 text-[8.5px] font-bold text-[#0E0E0D]">
                PARETO
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              <span className="text-[#8E897E]">IQ </span>
              <strong className="text-[#F4F1EA]">{activeModel.intelligenceIndex.toFixed(1)}</strong>
            </span>
            <span>
              <span className="text-[#8E897E]">SPD </span>
              <strong className="text-[#10B981]">
                {activeModel.outputSpeed ? `${formatSpeed(activeModel.outputSpeed)} t/s` : '—'}
              </strong>
            </span>
            <span>
              <span className="text-[#8E897E]">COST </span>
              <strong className="text-[#F59E0B]">{formatPrice(activeModel.blendedPrice)}/1M</strong>
            </span>
            <span>
              <span className="text-[#8E897E]">TTFT </span>
              <strong className="text-[#F4F1EA]">{formatLatency(activeModel.ttft)}</strong>
            </span>
            <span>
              <span className="text-[#8E897E]">CTX </span>
              <strong className="text-[#F4F1EA]">{formatContext(activeModel.contextWindow)}</strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Main Artificial Analysis Hardware Instrument Deck                         */
/* -------------------------------------------------------------------------- */
const ArtificialAnalysisDeck = React.memo(function ArtificialAnalysisDeck({
  data,
  loading = false,
  onAskAboutModel
}) {
  const [mode, setMode] = useState('matrix');
  const [sortKey, setSortKey] = useState('intelligence');
  const [familyOnly, setFamilyOnly] = useState(false);
  const [orgFilter, setOrgFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);

  const meta = data?.meta || {};
  const allModels = data?.models || [];
  const scatterModels = data?.scatterModels || [];

  const availableOrgs = useMemo(() => {
    const counts = new Map();
    allModels.slice(0, 45).forEach((m) => {
      counts.set(m.orgLabel, (counts.get(m.orgLabel) || 0) + 1);
    });
    return ['ALL', ...Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k)];
  }, [allModels]);

  // Active Top 10 slice based on sortKey, familyOnly & orgFilter
  const top10 = useMemo(() => {
    if (!familyOnly && orgFilter === 'ALL') {
      if (sortKey === 'intelligence') return data?.top10Intelligence || [];
      if (sortKey === 'speed') return data?.top10Speed || [];
      if (sortKey === 'cost') return data?.top10Cost || [];
      if (sortKey === 'latency') return data?.top10Latency || [];
      if (sortKey === 'value') return data?.top10Value || [];
    }

    let pool = [...allModels];
    if (orgFilter !== 'ALL') {
      pool = pool.filter((m) => m.orgLabel === orgFilter);
    }
    if (familyOnly) {
      const fMap = new Map();
      for (const m of pool) {
        const key = (m.releaseSlug || m.shortName).toLowerCase();
        if (!fMap.has(key) || m.intelligenceIndex > fMap.get(key).intelligenceIndex) {
          fMap.set(key, m);
        }
      }
      pool = Array.from(fMap.values());
    }

    // Apply capable floor when sorting by speed/cost/latency/value
    if (sortKey !== 'intelligence' && orgFilter === 'ALL') {
      const cap = pool.filter((m) => m.intelligenceIndex >= 35);
      if (cap.length >= 10) pool = cap;
    }

    pool = pool.filter((m) => {
      const v = getMetricValue(m, sortKey);
      return typeof v === 'number' && Number.isFinite(v) && (sortKey === 'cost' ? v > 0 : true);
    });

    pool.sort((a, b) => {
      const va = getMetricValue(a, sortKey);
      const vb = getMetricValue(b, sortKey);
      if (sortKey === 'cost' || sortKey === 'latency') return va - vb;
      return vb - va;
    });

    return pool.slice(0, 10).map((m, idx) => ({ ...m, rank: idx + 1 }));
  }, [data, allModels, sortKey, familyOnly, orgFilter]);

  const barMax = useMemo(() => {
    const vals = top10.map((m) => getMetricValue(m, sortKey)).filter((v) => typeof v === 'number' && v > 0);
    return vals.length ? Math.max(...vals) : 100;
  }, [top10, sortKey]);

  const barMin = useMemo(() => {
    const vals = top10.map((m) => getMetricValue(m, sortKey)).filter((v) => typeof v === 'number' && v > 0);
    if (!vals.length) return 0;
    if (sortKey === 'intelligence') return Math.max(0, Math.min(...vals) - 6);
    return 0;
  }, [top10, sortKey]);

  const podium = top10.slice(0, 3);
  const radarCandidates = (data?.top10Families?.length ? data.top10Families : data?.top10Intelligence) || [];

  return (
    <section className="hw-deck sd-contain-widget flex min-w-0 flex-col overflow-hidden">
      {/* Top Anodized Instrument Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#2B2926] px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#FF4D1C] shadow-[0_0_8px_rgba(255,77,28,0.8)]" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#F4F1EA]">
              Artificial Analysis // Top 10
            </span>
            <span className="border border-[#43403A] bg-[#21201D] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-[#FF7A4D]">
              {meta.indexVersion?.replace('Intelligence Index ', 'IDX ') || 'LIVE'}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#9E988C]">
            {meta.totalModels || 0} live models · IQ · Speed · Cost · TTFT
          </div>
        </div>

        {/* 3 Hardware Mode Switches */}
        <div className="flex flex-wrap items-center gap-1">
          {MODES.map((md) => {
            const Icon = md.icon;
            const active = mode === md.id;
            return (
              <button
                key={md.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(md.id)}
                className={`flex items-center gap-1 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-[9.5px] sm:tracking-[0.1em] ${
                  active ? 'hw-key-active' : 'hw-key'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span>{md.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Console Body */}
      <div className="p-3 sm:p-4">
        <div key={mode} className="sd-panel-fade">
        {loading && allModels.length === 0 ? (
          <HardwareDeckSkeleton rows={7} />
        ) : mode === 'radar' ? (
          <RadarCompareView candidates={radarCandidates} />
        ) : mode === 'frontier' ? (
          <FrontierMapView scatterModels={scatterModels} />
        ) : (
          <div className="space-y-4">
            {/* Rank-By Keycaps + Family Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {SORT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = sortKey === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSortKey(opt.id)}
                      className={`flex shrink-0 items-center gap-1 whitespace-nowrap px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.07em] ${
                        active ? 'hw-key-active' : 'hw-key'
                      }`}
                    >
                      <Icon className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-pressed={familyOnly}
                onClick={() => setFamilyOnly((v) => !v)}
                className={`sd-press-chip shrink-0 whitespace-nowrap px-2 py-1 font-mono text-[9px] uppercase tracking-[0.07em] ${
                  familyOnly ? 'border border-[#10B981] bg-[#10B981]/15 text-[#34D399]' : 'hw-key'
                }`}
                title="Deduplicate reasoning-level variants (max/xhigh/high) to 1 entry per model family"
              >
                {familyOnly ? '1 / FAMILY' : 'ALL VARIANTS'}
              </button>
            </div>

            {/* Lab Filter Pills */}
            <div className="flex flex-wrap items-center gap-1">
              {availableOrgs.map((org) => (
                <button
                  key={org}
                  type="button"
                  aria-pressed={orgFilter === org}
                  onClick={() => setOrgFilter(org)}
                  className={`sd-press-chip shrink-0 whitespace-nowrap border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.07em] sm:py-0.5 sm:tracking-[0.08em] ${
                    orgFilter === org
                      ? 'border-[#F4F1EA] bg-[#F4F1EA] font-bold text-[#141413]'
                      : 'border-[#2E2C28] text-[#A39E93] hover:border-[#545049] hover:text-[#F4F1EA]'
                  }`}
                >
                  {org}
                </button>
              ))}
            </div>

            {/* Top-3 Hero Telemetry Podium */}
            {podium.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {podium.map((m) => {
                  const color = getOrgColor(m.orgLabel, m.creatorColor);
                  const logos = getOrgLogos(m.orgLabel, m.creatorLogo);
                  const isExp = expandedId === m.id;
                  return (
                    <button
                      key={`pod-${m.id}`}
                      type="button"
                      aria-expanded={isExp}
                      onClick={() => setExpandedId(isExp ? null : m.id)}
                      className={`hw-well group relative cursor-pointer overflow-hidden p-3 text-left transition-colors ${
                        isExp ? 'border-[#FF4D1C] bg-[#141312]' : 'hover:border-[#59544B]'
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-[2.5px]"
                        style={{ backgroundColor: color }}
                      />
                      <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.09em]">
                        <span className={`flex items-center gap-1.5 ${m.rank === 1 ? 'font-bold text-[#FF7A4D]' : 'text-[#A8A397]'}`}>
                          <BrandLogo
                            src={logos.primary}
                            fallbackSrc={logos.fallback}
                            label={m.orgLabel}
                            color={color}
                            size={17}
                          />
                          <span>#{String(m.rank).padStart(2, '0')} {m.orgLabel}</span>
                        </span>
                        <span className="text-[#9E988C]">{formatContext(m.contextWindow)}</span>
                      </div>
                      <div className="mt-1.5 truncate text-[13px] font-bold text-[#F4F1EA]">
                        {m.shortName}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1 font-mono tabular-nums">
                          <span className="text-[22px] font-bold leading-none text-[#F4F1EA]">
                            {formatMetricDisplay(m, sortKey)}
                          </span>
                          <span className="text-[9.5px] uppercase text-[#9E988C]">
                            {formatMetricUnit(sortKey)}
                          </span>
                        </div>
                        <span className="font-mono text-[9.5px] tabular-nums text-[#A8A397]">
                          {sortKey !== 'speed' && m.outputSpeed ? `${formatSpeed(m.outputSpeed)} t/s` : ''}
                          {sortKey === 'speed' ? `IQ ${m.intelligenceIndex.toFixed(1)}` : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Top 10 Precision Instrument Rows */}
            <div className="border-t border-[#2B2926]">
              {/* Column Labels */}
              <div className="sd-aa-col-grid hidden items-center gap-2 border-b border-[#252320] px-2 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-[#9E988C] md:grid">
                <div>Model / Creator</div>
                <div className="sd-aa-bar-col">
                  {sortKey === 'intelligence'
                    ? 'IQ Bar'
                    : `${SORT_OPTIONS.find((s) => s.id === sortKey)?.label} Bar`}
                </div>
                <div className="text-right">IQ</div>
                <div className="text-right">Tok/s</div>
                <div className="text-right">$/1M</div>
                <div className="text-right">TTFT</div>
              </div>

              {top10.length === 0 ? (
                <div className="py-10 text-center font-mono text-[11px] text-[#A39E93]">
                  No Artificial Analysis models match this filter.
                </div>
              ) : (
                <div className="divide-y divide-[#23211E]">
                  {top10.map((m) => {
                    const color = getOrgColor(m.orgLabel, m.creatorColor);
                    const val = getMetricValue(m, sortKey);
                    let barPct = 0;
                    if (typeof val === 'number' && val > 0) {
                      if (sortKey === 'cost' || sortKey === 'latency') {
                        barPct = Math.max(12, Math.min(100, (1 - val / Math.max(val, barMax * 1.05)) * 88 + 12));
                      } else {
                        barPct = Math.max(10, Math.min(100, ((val - barMin) / Math.max(0.1, barMax - barMin)) * 100));
                      }
                    }
                    const isExpanded = expandedId === m.id;
                    const subs = m.subScores || {};
                    const logos = getOrgLogos(m.orgLabel, m.creatorLogo);

                    return (
                      <div key={m.id}>
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedId(isExpanded ? null : m.id)}
                          className={`sd-aa-col-grid grid w-full grid-cols-12 items-center gap-2 px-2 py-2.5 text-left transition-colors duration-150 md:grid ${
                            isExpanded ? 'bg-[#1E1D1B]' : 'hover:bg-[#191816]'
                          }`}
                        >
                          {/* Model & Rank */}
                          <div className="col-span-8 flex min-w-0 items-center gap-1.5 sm:gap-2 md:col-span-1">
                            <span
                              className={`w-4 shrink-0 font-mono text-[10px] font-bold tabular-nums sm:w-5 ${
                                m.rank === 1 ? 'text-[#FF7A4D]' : 'text-[#9E988C]'
                              }`}
                            >
                              {String(m.rank).padStart(2, '0')}
                            </span>
                            <span aria-hidden="true" className="h-5 w-[3px] shrink-0" style={{ backgroundColor: color }} />
                            <BrandLogo
                              src={logos.primary}
                              fallbackSrc={logos.fallback}
                              label={m.orgLabel}
                              color={color}
                              size={19}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[12px] font-semibold text-[#F4F1EA] sm:text-[12.5px]">
                                  {m.shortName}
                                </span>
                                {m.isOpenWeights && (
                                  <span className="shrink-0 border border-[#34D399]/60 px-1 font-mono text-[8.5px] uppercase text-[#34D399]">
                                    Open
                                  </span>
                                )}
                              </div>
                              <div className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[9px] text-[#9E988C] sm:text-[9.5px]">
                                <span className="truncate">{m.creator}</span>
                                <span aria-hidden="true">·</span>
                                <span className="shrink-0">{formatContext(m.contextWindow)}</span>
                                {m.isReasoning && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="shrink-0 text-[#C9C4B8]">RSN</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Analog Segmented Bar */}
                          <div className="sd-aa-bar-col hidden items-center gap-2 md:flex">
                            <div className="hw-tick-track relative h-3 flex-1 overflow-hidden bg-[#0D0D0C]">
                              <div
                                className="sd-bar-fill h-full w-full"
                                style={{
                                  transform: `scaleX(${Math.max(0.02, barPct / 100)})`,
                                  backgroundColor: m.rank === 1 ? '#FF4D1C' : color,
                                  opacity: 0.94
                                }}
                              />
                            </div>
                          </div>

                          {/* Numeric Readouts */}
                          <div className="hidden whitespace-nowrap text-right font-mono text-[11.5px] font-bold tabular-nums text-[#F4F1EA] md:block">
                            {m.intelligenceIndex.toFixed(1)}
                          </div>
                          <div className="hidden whitespace-nowrap text-right font-mono text-[11px] tabular-nums text-[#34D399] md:block">
                            {formatSpeed(m.outputSpeed)}
                          </div>
                          <div className="hidden whitespace-nowrap text-right font-mono text-[10.5px] tabular-nums text-[#FBBF24] md:block">
                            {formatPrice(m.blendedPrice)}
                          </div>
                          <div className="hidden items-center justify-end gap-1 whitespace-nowrap text-right font-mono text-[10px] tabular-nums text-[#B5B0A5] md:flex">
                            <span>{formatLatency(m.ttft)}</span>
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-[#FF7A4D] opacity-100' : 'opacity-55'
                              }`}
                            />
                          </div>

                          {/* Mobile compact readout */}
                          <div className="col-span-4 flex items-center justify-end gap-1.5 font-mono text-[11.5px] tabular-nums md:hidden">
                            <span className="font-bold text-[#F4F1EA]">
                              {formatMetricDisplay(m, sortKey)}
                            </span>
                            <span className="text-[9px] text-[#9E988C]">
                              {formatMetricUnit(sortKey)}
                            </span>
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-[#FF7A4D] opacity-100' : 'opacity-65'
                              }`}
                            />
                          </div>
                        </button>

                        {/* Expanded Sub-Benchmark Telemetry Drawer */}
                        <CollapsePanel open={isExpanded} lazyMount={true} exitDurationMs={230}>
                          <div className="border-t border-[#2E2C28] bg-[#0D0D0C] px-3 py-3 sm:px-4">
                            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-[0.09em] text-[#A8A397]">
                              <span>Sub-Benchmark Telemetry — {m.name}</span>
                              <div className="flex items-center gap-3">
                                <span className="tabular-nums">
                                  In {formatPrice(m.priceInput)} · Out {formatPrice(m.priceOutput)} / 1M
                                </span>
                                {onAskAboutModel && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onAskAboutModel(m);
                                    }}
                                    className="hw-key flex items-center gap-1 px-2 py-1 text-[9px] font-bold text-[#34D399] hover:border-[#34D399]"
                                  >
                                    <MessageSquare className="h-3 w-3" aria-hidden="true" />
                                    <span>Ask AGY</span>
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {[
                                { label: 'FrontierCode 2.0', val: subs.frontierCode !== null && subs.frontierCode !== undefined ? `${subs.frontierCode}%` : '—', pct: typeof subs.frontierCode === 'number' ? subs.frontierCode : null },
                                { label: 'Terminal-Bench 4.1', val: subs.terminalBench !== null && subs.terminalBench !== undefined ? `${subs.terminalBench}%` : '—', pct: typeof subs.terminalBench === 'number' ? subs.terminalBench : null },
                                { label: 'HLE Diamond', val: subs.hleDiamond !== null && subs.hleDiamond !== undefined ? `${subs.hleDiamond}%` : '—', pct: typeof subs.hleDiamond === 'number' ? subs.hleDiamond : null },
                                { label: 'Frontier Physics', val: subs.frontierPhysics !== null && subs.frontierPhysics !== undefined ? `${subs.frontierPhysics}%` : '—', pct: typeof subs.frontierPhysics === 'number' ? subs.frontierPhysics : null },
                                { label: 'Automation Bench', val: subs.automationBench !== null && subs.automationBench !== undefined ? `${subs.automationBench}%` : '—', pct: typeof subs.automationBench === 'number' ? subs.automationBench : null },
                                { label: 'Omniscience', val: m.omniscience !== null ? `${m.omniscience}` : '—', pct: null },
                                { label: 'Cost / Task', val: m.costPerTask !== null ? `$${m.costPerTask.toFixed(2)}` : '—', pct: null },
                                { label: 'Time / Task', val: m.timePerTaskMin !== null ? `${m.timePerTaskMin}m` : '—', pct: null }
                              ].map((tile) => (
                                <div
                                  key={tile.label}
                                  className="border border-[#292723] bg-[#161513] px-2.5 py-2"
                                >
                                  <div className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-[#9E988C]">
                                    {tile.label}
                                  </div>
                                  <div className="mt-0.5 font-mono text-[13.5px] font-bold tabular-nums text-[#F4F1EA]">
                                    {tile.val}
                                  </div>
                                  {tile.pct !== null && (
                                    <div className="mt-1.5 h-[3px] w-full overflow-hidden bg-[#0A0A09]" aria-hidden="true">
                                      <div
                                        className="sd-bar-fill h-full w-full"
                                        style={{
                                          transform: `scaleX(${Math.max(0.03, Math.min(1, tile.pct / 100))})`,
                                          backgroundColor: m.rank === 1 ? '#FF4D1C' : color
                                        }}
                                      />
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </CollapsePanel>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      </div>
    </section>
  );
});

export default ArtificialAnalysisDeck;
