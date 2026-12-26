import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, X } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { getCryptoLogos, getStockLogos } from '../lib/logos';
import { formatPct, formatQuote } from '../lib/format';

function MiniSpark({ points = [], positive = true }) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const w = 48;
  const h = 16;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1e-9, max - min);
  const path = points
    .map((v, i) => {
      const x = 1 + (i / (points.length - 1)) * (w - 2);
      const y = 1 + (1 - (v - min) / span) * (h - 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <polyline
        fill="none"
        stroke={positive ? '#10B981' : '#FF4D1C'}
        strokeWidth="1.4"
        points={path}
      />
    </svg>
  );
}

export default function FloatingMarketsWidget() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('all'); // 'all' | 'crypto' | 'tech'
  const [pinging, setPinging] = useState(false);
  const pingTimerRef = useRef(null);

  useEffect(() => () => {
    if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
  }, []);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;
    api.getData().then((d) => d && setData(d));
    const u1 = api.onDataUpdated((d) => setData(d));
    const u2 = api.onMarketsUpdated?.((markets) =>
      setData((prev) => (prev ? { ...prev, markets } : { markets }))
    );
    return () => {
      typeof u1 === 'function' && u1();
      typeof u2 === 'function' && u2();
    };
  }, []);

  const crypto = data?.markets?.crypto || [];
  const stocks = data?.markets?.stocks || [];

  const handlePing = async () => {
    if (pinging) return;
    setPinging(true);
    try {
      const updated = await window.signalDeck?.refreshMarkets?.();
      if (updated) setData((prev) => (prev ? { ...prev, markets: updated } : { markets: updated }));
    } finally {
      if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
      pingTimerRef.current = setTimeout(() => setPinging(false), 350);
    }
  };

  const rows = useMemo(() => {
    const mapCrypto = (c) => {
      const lg = getCryptoLogos(c);
      return { key: c.id, sym: c.symbol, name: c.name, price: c.price, currency: 'USD', chg: c.change24h, spark: c.sparkline, kind: 'C', logo: lg.primary, fallback: lg.fallback, darkBadge: lg.darkBadge };
    };
    const mapStock = (s) => {
      const lg = getStockLogos(s);
      return { key: s.symbol, sym: s.symbol, name: s.name, price: s.price, currency: s.currency || 'USD', chg: s.change1d, spark: s.sparkline, kind: 'S', logo: lg.primary, fallback: lg.fallback, darkBadge: false };
    };
    if (tab === 'crypto') return crypto.map(mapCrypto);
    if (tab === 'tech') return stocks.map(mapStock);
    return [
      ...crypto.map(mapCrypto),
      ...stocks
        .filter((s, idx) => idx < 5 || s.symbol === 'ANT' || s.symbol === 'ALV.DE' || s.symbol === 'SIE.DE' || s.symbol === 'SAP.DE')
        .map(mapStock)
    ];
  }, [tab, crypto, stocks]);

  return (
    <div className="h-screen w-screen bg-transparent p-1.5">
      <div className="floating-hw flex h-full w-full flex-col overflow-hidden">
        <div className="h-[3px] w-full shrink-0 bg-[#10B981]" />

        <div className="drag-region flex items-center justify-between border-b border-[#2A2825] px-3 py-2">
          <button
            onClick={() => window.signalDeck?.windowControl('open-main')}
            className="no-drag flex items-center gap-2 text-left"
          >
            <span className="h-1.5 w-1.5 animate-led-blink rounded-full bg-[#10B981]" />
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#F4F1EA]">
                MKTS // LIVE
              </div>
              <div className="font-mono text-[9px] uppercase tracking-[0.09em] text-[#9E988C]">
                Crypto &amp; Equities Tape
              </div>
            </div>
          </button>

          <div className="no-drag flex items-center gap-1">
            <button
              type="button"
              onClick={handlePing}
              className="p-1 text-[#9E988C] transition hover:text-[#34D399]"
              aria-label="Refresh quotes"
              title="Refresh quotes"
            >
              <RefreshCw className={`h-3 w-3 ${pinging ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('open-main')}
              className="p-1 text-[#9E988C] transition hover:text-[#F4F1EA]"
              aria-label="Open SignalDeck"
              title="Open SignalDeck"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('close-widget')}
              className="p-1 text-[#9E988C] transition hover:text-[#FF7A4D]"
              aria-label="Hide markets widget"
              title="Hide markets widget"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 border-b border-[#23211E] bg-[#121210] p-1.5">
          {[
            { id: 'all', label: 'ALL' },
            { id: 'crypto', label: 'CRYPTO' },
            { id: 'tech', label: 'STOCKS' }
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${
                tab === t.id ? 'hw-key-active' : 'hw-key'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div key={tab} className="sd-panel-fade hw-scroll flex-1 divide-y divide-[#22201D] overflow-y-auto px-3">
          {rows.length === 0 ? (
            <div className="py-10 text-center font-mono text-[10px] text-[#9E988C]">
              Awaiting quotes…
            </div>
          ) : (
            rows.map((r) => {
              const pos = (r.chg ?? 0) >= 0;
              return (
                <div key={r.key} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <BrandLogo
                      src={r.logo}
                      fallbackSrc={r.fallback}
                      label={r.sym}
                      color={r.kind === 'C' ? '#F59E0B' : '#38BDF8'}
                      size={16}
                      darkBadge={r.darkBadge}
                    />
                    <span className="font-mono text-[10.5px] font-bold text-[#F4F1EA]">
                      {r.sym}
                    </span>
                    <span className="truncate font-mono text-[8.5px] text-[#9E988C]">
                      {r.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <MiniSpark points={r.spark} positive={pos} />
                    <span className="w-[58px] text-right font-mono text-[10.5px] font-bold tabular-nums text-[#F4F1EA]">
                      {formatQuote(r.price, r.currency)}
                    </span>
                    <span
                      className={`w-[46px] text-right font-mono text-[9.5px] font-bold tabular-nums ${
                        pos ? 'text-[#10B981]' : 'text-[#FF4D1C]'
                      }`}
                    >
                      {formatPct(r.chg)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
