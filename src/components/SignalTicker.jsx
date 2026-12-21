import React, { useMemo } from 'react';
import { formatPct, formatPrice, formatQuote, formatSpeed } from '../lib/format';

export default function SignalTicker({ aa, lmarena, markets, news }) {
  const items = useMemo(() => {
    const out = [];

    // Crypto wire: BTC, ETH, SOL, XRP
    (markets?.crypto || []).forEach((c) => {
      const pos = (c.change24h ?? 0) >= 0;
      out.push({
        key: `crypto-${c.symbol}`,
        tag: c.symbol,
        text: formatQuote(c.price),
        metric: formatPct(c.change24h),
        accent: pos ? '#10B981' : '#FF4D1C'
      });
    });

    // Top Tech Movers + Allianz SE
    (markets?.stocks || [])
      .filter((s, idx) => idx < 4 || s.symbol === 'ALV.DE')
      .forEach((s) => {
        const pos = (s.change1d ?? 0) >= 0;
        out.push({
          key: `stock-${s.symbol}`,
          tag: s.symbol,
          text: formatQuote(s.price, s.currency),
          metric: formatPct(s.change1d),
          accent: pos ? '#10B981' : '#FF4D1C'
        });
      });

    const topAA = aa?.top10Intelligence || [];
    topAA.slice(0, 4).forEach((m) => {
      out.push({
        key: `aa-${m.id}`,
        tag: `AA #${String(m.rank).padStart(2, '0')}`,
        text: m.shortName,
        metric: `${m.intelligenceIndex.toFixed(1)} IQ${m.blendedPrice !== null ? ` · ${formatPrice(m.blendedPrice)}` : ''}`,
        hot: m.rank === 1
      });
    });

    const speedKing = aa?.top10Speed?.[0];
    if (speedKing) {
      out.push({
        key: 'aa-speed',
        tag: 'SPEED KING',
        text: speedKing.shortName,
        metric: `${formatSpeed(speedKing.outputSpeed)} TOK/S`,
        accent: '#10B981'
      });
    }

    const lm1 = lmarena?.models?.[0];
    if (lm1) {
      out.push({
        key: 'lm-1',
        tag: 'ARENA #01',
        text: lm1.model,
        metric: `${lm1.rating} ELO`
      });
    }

    (news || []).slice(0, 5).forEach((n) => {
      out.push({
        key: `news-${n.id}`,
        tag: `SIG ${n.signalScore}/10`,
        text: n.title.length > 68 ? `${n.title.slice(0, 65)}…` : n.title,
        metric: n.source.toUpperCase(),
        hot: n.signalScore >= 8
      });
    });

    return out;
  }, [aa, lmarena, markets, news]);

  if (items.length === 0) return null;

  const renderStrip = (prefix) =>
    items.map((it) => (
      <span
        key={`${prefix}-${it.key}`}
        className="mx-5 inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-[10px] tracking-[0.06em]"
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{
            backgroundColor: it.hot ? '#FF4D1C' : it.accent || '#7A756B'
          }}
        />
        <span
          className="font-bold uppercase tracking-[0.1em]"
          style={{ color: it.hot ? '#FF4D1C' : it.accent || '#B8B2A6' }}
        >
          {it.tag}
        </span>
        <span className="font-sans text-[11px] font-medium text-[#F4F1EA]">
          {it.text}
        </span>
        <span className="text-[#9E988C] tabular-nums">{it.metric}</span>
      </span>
    ));

  return (
    <div
      className="flex h-[28px] shrink-0 items-center overflow-hidden border-b select-none"
      style={{
        backgroundColor: 'var(--sd-ticker-bg)',
        color: 'var(--sd-ticker-ink)',
        borderColor: 'var(--sd-rule)'
      }}
    >
      <div className="z-10 flex h-full shrink-0 items-center gap-1.5 bg-[#FF4D1C] px-3 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-[#FAF7F0]">
        <span className="h-1.5 w-1.5 animate-led-blink rounded-full bg-[#FAF7F0]" />
        WIRE
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="ticker-track flex w-max animate-ticker items-center">
          {renderStrip('a')}
          {renderStrip('b')}
        </div>
      </div>
    </div>
  );
}
