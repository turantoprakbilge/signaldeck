import React, { useMemo, useState } from 'react';
import { formatPct, formatPrice, formatQuote, formatSpeed } from '../lib/format';

const SignalTicker = React.memo(function SignalTicker({ aa, lmarena, markets, news, mediaMeta }) {
  const [paused, setPaused] = useState(false);

  const items = useMemo(() => {
    const out = [];

    // Live Now Playing / On Air wire item
    if (mediaMeta?.title) {
      out.push({
        key: `media-${mediaMeta.id}`,
        tag: mediaMeta.isPlaying ? `♪ ${mediaMeta.platformShort}` : `❚❚ ${mediaMeta.platformShort}`,
        text: mediaMeta.title.length > 52 ? `${mediaMeta.title.slice(0, 49)}…` : mediaMeta.title,
        metric: mediaMeta.artist || mediaMeta.platformLabel,
        accent: mediaMeta.platformColor || '#1DB954'
      });
    }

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

    // Top Tech Movers + Focus Equities (ANT, ALV.DE, SIE.DE, SAP.DE)
    const pinnedStocks = new Set(['ANT', 'ALV.DE', 'SIE.DE', 'SAP.DE']);
    (markets?.stocks || [])
      .filter((s, idx) => idx < 4 || pinnedStocks.has(s.symbol))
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
        tag: lmarena?.defaultBoard === 'styleControl' ? 'ARENA SC #01' : 'ARENA #01',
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
  }, [aa, lmarena, markets, news, mediaMeta]);

  if (items.length === 0) return null;

  const renderStrip = (prefix) =>
    items.map((it) => (
      <span
        key={`${prefix}-${it.key}`}
        className="mx-5 inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-[10px] tracking-[0.06em]"
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full"
          style={{
            backgroundColor: it.hot ? '#FF5722' : it.accent || '#8E897E'
          }}
        />
        <span
          className="font-bold uppercase tracking-[0.1em]"
          style={{ color: it.hot ? '#FF7A4D' : it.accent || '#C9C4B8' }}
        >
          {it.tag}
        </span>
        <span className="font-sans text-[11px] font-medium text-[#F4F1EA]">
          {it.text}
        </span>
        <span className="text-[#ABA599] tabular-nums">{it.metric}</span>
      </span>
    ));

  return (
    <div
      role="region"
      aria-label="Live signal ticker"
      className="sd-ticker-bar flex h-[28px] shrink-0 items-center overflow-hidden border-b select-none"
      style={{
        backgroundColor: 'var(--sd-ticker-bg)',
        color: 'var(--sd-ticker-ink)',
        borderColor: 'var(--sd-rule)'
      }}
    >
      <button
        type="button"
        aria-pressed={paused}
        onClick={() => setPaused((p) => !p)}
        className="sd-ticker-btn z-10 flex h-full shrink-0 items-center gap-1.5 bg-[#BF320B] px-3 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FAF7F0] transition-[filter] hover:brightness-110"
        title={paused ? 'Resume wire ticker' : 'Pause wire ticker'}
        aria-label={paused ? 'Resume wire ticker' : 'Pause wire ticker'}
      >
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full bg-[#FAF7F0] ${paused ? 'opacity-45' : 'animate-led-blink'}`} />
        {paused ? 'HOLD' : 'WIRE'}
      </button>
      <div className="ticker-viewport relative h-full flex-1 overflow-hidden">
        <div className={`ticker-track flex h-full w-max animate-ticker items-center ${paused ? 'ticker-paused' : ''}`}>
          {renderStrip('a')}
          {renderStrip('b')}
        </div>
      </div>
    </div>
  );
});

export default SignalTicker;
