import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, MessageSquare } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getCryptoLogos, getStockLogos } from '../lib/logos';
import { formatPct, formatQuote, formatRelativeTime } from '../lib/format';

const Sparkline = React.memo(function Sparkline({ points = [], positive = true, width = 88, height = 26, dark = false, className = 'overflow-visible' }) {
  if (!Array.isArray(points) || points.length < 2) {
    return (
      <div
        style={{ width, height }}
        className={`flex shrink-0 items-center justify-center font-mono text-[8px] opacity-35 ${className}`}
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
  const last = coords[coords.length - 1];
  const color = positive ? '#10B981' : '#FF4D1C';

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className}>
      <line
        x1={pad}
        y1={height / 2}
        x2={width - pad}
        y2={height / 2}
        stroke={dark ? '#2B2926' : 'var(--sd-rule-faint)'}
        strokeDasharray="2 2"
      />
      <polyline fill="none" stroke={color} strokeWidth="1.6" points={path} strokeLinejoin="round" />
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

const MarketsTapeWidget = React.memo(function MarketsTapeWidget({ data, onPingMarkets, onAskAboutAsset }) {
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
    <section
      className="sd-contain-widget min-w-0 overflow-hidden border"
      style={{
        borderColor: 'var(--sd-rule)',
        backgroundColor: 'var(--sd-surface)'
      }}
    >
      {/* Header Rail */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-2 sm:px-3.5 sm:py-2.5"
        style={{ borderColor: 'var(--sd-rule-soft)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] sm:tracking-[0.15em]">
              Market Telemetry // Stocks &amp; Crypto
            </div>
            <div
              className="font-mono text-[8.5px] uppercase tracking-[0.08em] sm:tracking-[0.1em]"
              style={{ color: 'var(--sd-ink-muted)' }}
            >
              BTC · ETH · SOL · XRP + {stocks.length || 14} Equities (incl. ANT, ALV.DE, SIE.DE, SAP.DE)
              {data?.fetchedAt ? ` · ${formatRelativeTime(data.fetchedAt)}` : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* View Toggle */}
          <div className="flex items-center gap-1">
            {[
              { id: 'all', label: 'ALL' },
              { id: 'crypto', label: 'CRYPTO 4' },
              { id: 'tech', label: `STOCKS ${stocks.length || 14}` }
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setView(t.id)}
                className={`px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.09em] transition ${
                  view === t.id ? 'bg-[#151412] text-[#F4F1EA]' : 'border opacity-70 hover:opacity-100'
                }`}
                style={view === t.id ? undefined : { borderColor: 'var(--sd-rule-soft)' }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Period Toggle */}
          <div className="flex items-center gap-0.5 border p-0.5" style={{ borderColor: 'var(--sd-rule-soft)' }}>
            {[
              { id: '1d', label: '1D/24H' },
              { id: '5d', label: '5D/7D' }
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase ${
                  period === p.id ? 'bg-[#FF4D1C] text-[#FAF7F0]' : 'opacity-60 hover:opacity-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Fast Ping Refresh */}
          {onAskAboutAsset && (
            <button
              onClick={() => onAskAboutAsset(null, 'all')}
              className="keycap-btn px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              title="Ask local Antigravity to analyze the full markets tape"
            >
              <MessageSquare className="h-2.5 w-2.5 text-[#10B981]" />
              ASK AGY
            </button>
          )}
          <button
            onClick={handlePing}
            disabled={pinging}
            className="keycap-btn px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
            title="Refresh live stock & crypto quotes (1–2s)"
          >
            <RefreshCw className={`h-2.5 w-2.5 ${pinging ? 'animate-spin' : ''}`} />
            PING
          </button>
        </div>
      </div>

      {/* Crypto 4 Hardware Wells */}
      {showCrypto && (
        <div
          className={`grid grid-cols-2 gap-2 p-2.5 sm:grid-cols-4 sm:gap-2.5 sm:p-3 ${
            showStocks ? 'border-b' : ''
          }`}
          style={{
            backgroundColor: '#121210',
            borderColor: 'var(--sd-rule-soft)'
          }}
        >
          {crypto.length === 0 ? (
            <div className="col-span-full py-4 text-center font-mono text-[10px] text-[#8E897E]">
              Awaiting crypto quotes...
            </div>
          ) : (
            cryptoRows.map(({ item: c, logos, accent }) => {
              const chg = period === '5d' ? (c.change7d ?? c.change24h) : c.change24h;
              const pos = (chg ?? 0) >= 0;
              return (
                <div
                  key={c.id}
                  onClick={() => onAskAboutAsset?.(c, 'crypto')}
                  className={`hw-well relative min-w-0 overflow-hidden p-2 sm:p-2.5 ${onAskAboutAsset ? 'cursor-pointer transition hover:border-[#10B981]' : ''}`}
                  title={onAskAboutAsset ? `Click to ask Antigravity about ${c.symbol}` : undefined}
                >
                  <div
                    className="absolute inset-x-0 top-0 h-[2px]"
                    style={{ backgroundColor: accent }}
                  />
                  <div className="flex items-center justify-between gap-1 font-mono text-[9px]">
                    <span className="flex min-w-0 items-center gap-1 font-bold tracking-[0.1em] text-[#F4F1EA] sm:gap-1.5 sm:tracking-[0.12em]">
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
                        pos ? 'text-[#10B981]' : 'text-[#FF4D1C]'
                      }`}
                    >
                      {formatPct(chg)}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[14px] font-bold leading-none tabular-nums text-[#F4F1EA] sm:text-[16px]">
                    {formatQuote(c.price)}
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-1">
                    <span className="min-w-0 truncate font-mono text-[8px] uppercase text-[#7D786E]">
                      {c.name}
                    </span>
                    <Sparkline
                      points={c.sparkline}
                      positive={pos}
                      width={64}
                      height={22}
                      dark
                      className="h-[18px] w-[48px] shrink-0 overflow-visible sm:h-[22px] sm:w-[64px]"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tech & EU Equities Broadsheet Quotation Table */}
      {showStocks && (
        <div className="p-2.5 sm:p-3">
          {stocks.length === 0 ? (
            <div className="py-6 text-center font-mono text-[10px]" style={{ color: 'var(--sd-ink-muted)' }}>
              Awaiting tech stock quotes...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
              {stockRows.map(({ item: s, logos }) => {
                const chg = period === '5d' ? s.change5d : s.change1d;
                const pos = (chg ?? 0) >= 0;
                return (
                  <div
                    key={s.symbol}
                    onClick={() => onAskAboutAsset?.(s, 'stock')}
                    className={`flex min-w-0 items-center justify-between gap-2 border-b py-2 sm:py-1.5 ${onAskAboutAsset ? 'cursor-pointer transition hover:bg-[var(--sd-surface-hover)]' : ''}`}
                    style={{ borderColor: 'var(--sd-rule-faint)' }}
                    title={onAskAboutAsset ? `Click to ask Antigravity about ${s.symbol}` : undefined}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <BrandLogo
                        src={logos.primary}
                        fallbackSrc={logos.fallback}
                        label={s.symbol}
                        color="#151412"
                        size={20}
                      />
                      <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-2">
                        <span
                          className="inline-flex w-fit shrink-0 justify-center border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.04em] sm:w-[54px] sm:px-1"
                          style={{
                            borderColor: 'var(--sd-rule)',
                            backgroundColor: 'var(--sd-bg)'
                          }}
                        >
                          {s.symbol}
                        </span>
                        <span
                          className="mt-0.5 truncate text-[10.5px] font-medium sm:mt-0 sm:text-[11.5px]"
                          style={{ color: 'var(--sd-ink-secondary)' }}
                        >
                          {s.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                      <Sparkline
                        points={s.sparkline}
                        positive={pos}
                        width={56}
                        height={18}
                        className="h-[18px] w-[46px] shrink-0 overflow-visible sm:w-[56px]"
                      />
                      <div className="flex min-w-[66px] flex-col items-end leading-tight sm:min-w-0 sm:flex-row sm:items-center sm:gap-2.5">
                        <span className="text-right font-mono text-[11px] font-bold tabular-nums sm:w-[62px]">
                          {formatQuote(s.price, s.currency)}
                        </span>
                        <span
                          className={`text-right font-mono text-[9.5px] font-bold tabular-nums sm:w-[52px] sm:text-[10px] ${
                            pos ? 'text-[#059669]' : 'text-[#E11D48]'
                          }`}
                        >
                          {formatPct(chg)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
});

export default MarketsTapeWidget;
