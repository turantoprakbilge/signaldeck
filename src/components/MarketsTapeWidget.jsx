import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { RefreshCw, MessageSquare } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getCryptoLogos, getStockLogos } from '../lib/logos';
import { formatPct, formatQuote, formatRelativeTime } from '../lib/format';
import { SkeletonLine } from './SkeletonBlock';

const Sparkline = React.memo(function Sparkline({
  points = [],
  positive = true,
  width = 88,
  height = 26,
  dark = false,
  className = 'overflow-visible'
}) {
  const gradId = useId().replace(/:/g, '');
  if (!Array.isArray(points) || points.length < 2) {
    return (
      <div
        style={{ width, height }}
        className={`flex shrink-0 items-center justify-center font-mono text-[9px] opacity-40 ${className}`}
      >
        —
      </div>
    );
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1e-9, max - min);
  const pad = 2;
  const coords = points.map((v, i) => {
    const x = pad + (i / (points.length - 1)) * (width - pad * 2);
    const y = pad + (1 - (v - min) / span) * (height - pad * 2);
    return [x, y];
  });
  const path = coords.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const areaPath = `M ${coords[0][0].toFixed(1)} ${height - pad} L ${coords
    .map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
    .join(' L ')} L ${coords[coords.length - 1][0].toFixed(1)} ${height - pad} Z`;
  const last = coords[coords.length - 1];
  const color = positive ? '#10B981' : '#FF4D1C';

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={dark ? '0.32' : '0.24'} />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1={pad}
        y1={height / 2}
        x2={width - pad}
        y2={height / 2}
        stroke={dark ? '#2B2926' : 'var(--sd-rule-faint)'}
        strokeDasharray="2 2"
      />
      <path d={areaPath} fill={`url(#${gradId})`} />
      <polyline fill="none" stroke={color} strokeWidth="1.65" points={path} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="2.2" fill={color} />
    </svg>
  );
});

const CRYPTO_COLORS = {
  BTC: '#F59E0B',
  ETH: '#818CF8',
  SOL: '#10B981',
  XRP: '#38BDF8'
};

const MarketsTapeWidget = React.memo(function MarketsTapeWidget({
  data,
  loading = false,
  onPingMarkets,
  onAskAboutAsset
}) {
  const [view, setView] = useState('all'); // 'all' | 'crypto' | 'tech'
  const [period, setPeriod] = useState('1d'); // '1d' | '5d'
  const [pinging, setPinging] = useState(false);

  const pingTimerRef = useRef(null);

  useEffect(() => () => {
    if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
  }, []);

  const cryptoRows = useMemo(
    () =>
      (data?.crypto || []).map((c) => ({
        item: c,
        logos: getCryptoLogos(c),
        accent: CRYPTO_COLORS[c.symbol] || '#FF4D1C'
      })),
    [data?.crypto]
  );

  const stockRows = useMemo(
    () =>
      (data?.stocks || []).map((s) => ({
        item: s,
        logos: getStockLogos(s)
      })),
    [data?.stocks]
  );

  const crypto = data?.crypto || [];
  const stocks = data?.stocks || [];

  const breadth = useMemo(() => {
    let up = 0;
    let down = 0;
    crypto.forEach((c) => {
      const chg = period === '5d' ? (c.change7d ?? c.change24h) : c.change24h;
      if ((chg ?? 0) >= 0) up++;
      else down++;
    });
    stocks.forEach((s) => {
      const chg = period === '5d' ? s.change5d : s.change1d;
      if ((chg ?? 0) >= 0) up++;
      else down++;
    });
    return { up, down };
  }, [crypto, stocks, period]);

  const handlePing = async () => {
    if (pinging || !onPingMarkets) return;
    setPinging(true);
    try {
      await onPingMarkets();
    } finally {
      if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
      pingTimerRef.current = setTimeout(() => setPinging(false), 350);
    }
  };

  const showCrypto = view === 'all' || view === 'crypto';
  const showStocks = view === 'all' || view === 'tech';

  return (
    <section className="sd-editorial-card sd-contain-widget min-w-0 overflow-hidden">
      {/* Header Rail */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-4"
        style={{ borderColor: 'var(--sd-rule-soft)' }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.13em]">
                Market Telemetry
              </span>
              {breadth.up + breadth.down > 0 && (
                <span
                  className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tabular-nums"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
                  title="Advancers vs decliners for the selected period"
                >
                  <span className="sd-text-positive">{breadth.up}▲</span>
                  <span className="opacity-35">/</span>
                  <span className="sd-text-negative">{breadth.down}▼</span>
                </span>
              )}
            </div>
            <div
              className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.07em]"
              style={{ color: 'var(--sd-ink-muted)' }}
            >
              BTC · ETH · SOL · XRP + {stocks.length || 14} equities
              {data?.fetchedAt ? ` · ${formatRelativeTime(data.fetchedAt)}` : ''}
            </div>
          </div>
        </div>

        <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {/* View + Period Row */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              {[
                { id: 'all', label: 'All' },
                { id: 'crypto', label: 'Crypto' },
                { id: 'tech', label: `Stocks ${stocks.length || 14}` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={view === t.id}
                  onClick={() => setView(t.id)}
                  className={`sd-press-chip whitespace-nowrap px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] ${
                    view === t.id ? 'sd-chip-active' : 'border opacity-80 hover:opacity-100'
                  }`}
                  style={view === t.id ? undefined : { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex shrink-0 items-center gap-0.5 border p-0.5" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}>
              {[
                { id: '1d', label: '1D' },
                { id: '5d', label: '5D' }
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={period === p.id}
                  onClick={() => setPeriod(p.id)}
                  className={`sd-press-chip px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
                    period === p.id ? 'sd-accent-fill' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Action Row (no orphan PING button on narrow phones) */}
          <div className="flex items-center gap-1.5 sm:justify-end">
            {onAskAboutAsset && (
              <button
                type="button"
                onClick={() => onAskAboutAsset(null, 'all')}
                className="keycap-btn flex-1 px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.07em] sm:flex-none"
                title="Ask local Antigravity to analyze the full markets tape"
              >
                <MessageSquare className="h-3 w-3 sd-text-positive" aria-hidden="true" />
                <span>Ask AGY</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePing}
              disabled={pinging}
              className="keycap-btn flex-1 px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.07em] sm:flex-none"
              title="Refresh live stock & crypto quotes (1–2s)"
            >
              <RefreshCw className={`h-3 w-3 ${pinging ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Ping</span>
            </button>
          </div>
        </div>
      </div>

      {/* Crypto 4 Hardware Wells */}
      <div key={`${view}-${period}`} className="sd-panel-fade">
        {showCrypto && (
          <div
            className={`grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4 sm:p-3.5 ${
              showStocks ? 'border-b' : ''
            }`}
            style={{
              backgroundColor: '#121210',
              borderColor: 'var(--sd-rule-soft)'
            }}
          >
            {loading && crypto.length === 0 ? (
              [0, 1, 2, 3].map((i) => (
                <div key={i} className="hw-well space-y-2 p-2.5">
                  <div className="flex items-center justify-between">
                    <SkeletonLine dark className="h-4 w-12" />
                    <SkeletonLine dark className="h-3 w-10" />
                  </div>
                  <SkeletonLine dark className="h-5 w-20" />
                  <SkeletonLine dark className="h-4 w-full" />
                </div>
              ))
            ) : crypto.length === 0 ? (
              <div className="col-span-full py-5 text-center font-mono text-[10.5px] text-[#A39E93]">
                Awaiting live crypto quotes…
              </div>
            ) : (
              cryptoRows.map(({ item: c, logos, accent }) => {
                const chg = period === '5d' ? (c.change7d ?? c.change24h) : c.change24h;
                const pos = (chg ?? 0) >= 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onAskAboutAsset?.(c, 'crypto')}
                    className={`hw-well relative min-w-0 overflow-hidden p-2.5 text-left transition-colors ${
                      onAskAboutAsset ? 'cursor-pointer hover:border-[#10B981]' : 'cursor-default'
                    }`}
                    title={onAskAboutAsset ? `Ask Antigravity about ${c.symbol}` : undefined}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[2.5px]"
                      style={{ backgroundColor: accent }}
                    />
                    <div className="flex items-center justify-between gap-1 font-mono text-[9.5px]">
                      <span className="flex min-w-0 items-center gap-1.5 font-bold tracking-[0.08em] text-[#F4F1EA]">
                        <BrandLogo
                          src={logos.primary}
                          fallbackSrc={logos.fallback}
                          label={c.symbol}
                          color={accent}
                          size={18}
                          darkBadge={logos.darkBadge}
                        />
                        <span className="truncate">{c.symbol}</span>
                      </span>
                      <span
                        className={`shrink-0 font-bold tabular-nums ${
                          pos ? 'text-[#34D399]' : 'text-[#FF7A4D]'
                        }`}
                      >
                        {formatPct(chg)}
                      </span>
                    </div>
                    <div className="mt-1.5 truncate font-mono text-[15px] font-bold leading-none tabular-nums text-[#F4F1EA] sm:text-[17px]">
                      {formatQuote(c.price)}
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-1.5">
                      <span className="min-w-0 truncate font-mono text-[9px] uppercase text-[#9E988C]">
                        {c.name}
                      </span>
                      <Sparkline
                        points={c.sparkline}
                        positive={pos}
                        width={64}
                        height={24}
                        dark
                        className="h-[20px] w-[52px] shrink-0 overflow-visible sm:h-[24px] sm:w-[64px]"
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* Tech & EU Equities Broadsheet Quotation Table */}
        {showStocks && (
          <div className="p-3 sm:p-4">
            {loading && stocks.length === 0 ? (
              <div className="grid grid-cols-1 gap-x-5 gap-y-2 md:grid-cols-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 border-b py-2" style={{ borderColor: 'var(--sd-rule-faint)' }}>
                    <div className="flex items-center gap-2">
                      <SkeletonLine className="h-5 w-5 rounded-[3px]" />
                      <SkeletonLine className="h-4 w-12" />
                      <SkeletonLine className="h-3.5 w-20" />
                    </div>
                    <SkeletonLine className="h-4 w-24" />
                  </div>
                ))}
              </div>
            ) : stocks.length === 0 ? (
              <div className="py-6 text-center font-mono text-[10.5px]" style={{ color: 'var(--sd-ink-muted)' }}>
                Awaiting live stock quotes…
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
                {stockRows.map(({ item: s, logos }) => {
                  const chg = period === '5d' ? s.change5d : s.change1d;
                  const pos = (chg ?? 0) >= 0;
                  return (
                    <button
                      key={s.symbol}
                      type="button"
                      onClick={() => onAskAboutAsset?.(s, 'stock')}
                      className={`-mx-1.5 flex min-w-0 items-center justify-between gap-2 border-b px-1.5 py-2.5 text-left transition-colors sm:py-2 ${
                        onAskAboutAsset ? 'cursor-pointer hover:bg-[var(--sd-surface-hover)]' : 'cursor-default'
                      }`}
                      style={{ borderColor: 'var(--sd-rule-faint)' }}
                      title={onAskAboutAsset ? `Ask Antigravity about ${s.symbol}` : undefined}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <BrandLogo
                          src={logos.primary}
                          fallbackSrc={logos.fallback}
                          label={s.symbol}
                          color="#141311"
                          size={20}
                        />
                        <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-2">
                          <span
                            className="inline-flex w-fit shrink-0 justify-center border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.04em] sm:w-[56px] sm:px-1"
                            style={{
                              borderColor: 'var(--sd-rule-soft)',
                              backgroundColor: 'var(--sd-bg)'
                            }}
                          >
                            {s.symbol}
                          </span>
                          <span
                            className="mt-0.5 truncate text-[11px] font-medium sm:mt-0 sm:text-[12px]"
                            style={{ color: 'var(--sd-ink-secondary)' }}
                          >
                            {s.name}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                        <Sparkline
                          points={s.sparkline}
                          positive={pos}
                          width={58}
                          height={20}
                          className="h-[20px] w-[46px] shrink-0 overflow-visible sm:w-[58px]"
                        />
                        <div className="flex min-w-[68px] flex-col items-end leading-tight sm:min-w-0 sm:flex-row sm:items-center sm:gap-2.5">
                          <span className="text-right font-mono text-[11.5px] font-bold tabular-nums sm:w-[64px]">
                            {formatQuote(s.price, s.currency)}
                          </span>
                          <span
                            className={`text-right font-mono text-[10px] font-bold tabular-nums sm:w-[54px] ${
                              pos ? 'sd-text-positive' : 'sd-text-negative'
                            }`}
                          >
                            {formatPct(chg)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
});

export default MarketsTapeWidget;
