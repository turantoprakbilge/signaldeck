import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { getOrgLogos } from '../lib/logos';
import { formatPrice, formatSpeed, getOrgColor } from '../lib/format';

export default function FloatingBenchmarksWidget() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('iq'); // 'iq' | 'speed' | 'cost'
  const [showAll10, setShowAll10] = useState(false);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;
    api.getData().then((d) => d && setData(d));
    const unsub = api.onDataUpdated((d) => setData(d));
    return () => typeof unsub === 'function' && unsub();
  }, []);

  const aa = data?.benchmarks?.artificialAnalysis;
  const rows = useMemo(() => {
    let list = [];
    if (tab === 'speed') list = aa?.top10Speed || [];
    else if (tab === 'cost') list = aa?.top10Cost || [];
    else list = aa?.top10Intelligence || [];
    return showAll10 ? list.slice(0, 10) : list.slice(0, 6);
  }, [aa, tab, showAll10]);

  const maxVal = useMemo(() => {
    const vals = rows
      .map((m) => (tab === 'speed' ? m.outputSpeed : tab === 'cost' ? m.blendedPrice : m.intelligenceIndex))
      .filter((v) => typeof v === 'number' && v > 0);
    return vals.length ? Math.max(...vals) : 100;
  }, [rows, tab]);

  const minIq = rows.length ? Math.max(0, Math.min(...rows.map((m) => m.intelligenceIndex)) - 5) : 0;

  return (
    <div className="h-screen w-screen bg-transparent p-1.5">
      <div className="floating-hw flex h-full w-full flex-col overflow-hidden">
        {/* Top Orange Accent Strip */}
        <div className="h-[3px] w-full shrink-0 bg-[#FF4D1C]" />

        {/* Drag Header */}
        <div className="drag-region flex items-center justify-between border-b border-[#2A2825] px-3 py-2">
          <button
            onClick={() => window.signalDeck?.windowControl('open-main')}
            className="no-drag flex items-center gap-2 text-left"
            title="Open SignalDeck"
          >
            <span className="h-1.5 w-1.5 animate-led-blink rounded-full bg-[#FF4D1C]" />
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#F4F1EA]">
                AA // TOP {showAll10 ? 10 : 6}
              </div>
              <div className="font-mono text-[9px] uppercase tracking-[0.09em] text-[#9E988C]">
                Artificial Analysis Live
              </div>
            </div>
          </button>

          <div className="no-drag flex items-center gap-1">
            <button
              onClick={() => setShowAll10((v) => !v)}
              className="hw-key px-1.5 py-0.5 font-mono text-[8px] uppercase"
              title="Toggle 6 or 10 rows"
            >
              {showAll10 ? 'TOP 6' : 'TOP 10'}
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('open-main')}
              className="p-1 text-[#9E988C] transition hover:text-[#F4F1EA]"
              aria-label="Open full dashboard"
              title="Open full dashboard"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('close-widget')}
              className="p-1 text-[#9E988C] transition hover:text-[#FF7A4D]"
              aria-label="Hide floating widget"
              title="Hide floating widget"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mode Mini-Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-[#23211E] bg-[#121210] p-1.5">
          {[
            { id: 'iq', label: 'IQ INDEX' },
            { id: 'speed', label: 'TOK/S' },
            { id: 'cost', label: 'LOW $/1M' }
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

        {/* Model Telemetry List */}
        <div key={`${tab}-${showAll10}`} className="sd-panel-fade hw-scroll flex-1 divide-y divide-[#22201D] overflow-y-auto px-3">
          {rows.length === 0 ? (
            <div className="py-10 text-center font-mono text-[10px] text-[#9E988C]">
              Awaiting telemetry…
            </div>
          ) : (
            rows.map((m) => {
              const color = getOrgColor(m.orgLabel, m.creatorColor);
              let pct = 15;
              let readout = '';
              if (tab === 'speed') {
                pct = m.outputSpeed ? Math.max(12, (m.outputSpeed / Math.max(1, maxVal)) * 100) : 10;
                readout = `${formatSpeed(m.outputSpeed)} t/s`;
              } else if (tab === 'cost') {
                pct = m.blendedPrice ? Math.max(15, (1 - m.blendedPrice / Math.max(m.blendedPrice, maxVal * 1.1)) * 85 + 15) : 10;
                readout = formatPrice(m.blendedPrice);
              } else {
                pct = Math.max(12, ((m.intelligenceIndex - minIq) / Math.max(1, maxVal - minIq)) * 100);
                readout = m.intelligenceIndex.toFixed(1);
              }
              return (
                <div key={m.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`w-4 shrink-0 font-mono text-[9.5px] font-bold tabular-nums ${
                          m.rank === 1 ? 'text-[#FF7A4D]' : 'text-[#9E988C]'
                        }`}
                      >
                        {String(m.rank).padStart(2, '0')}
                      </span>
                      <BrandLogo
                        src={getOrgLogos(m.orgLabel, m.creatorLogo).primary}
                        fallbackSrc={getOrgLogos(m.orgLabel, m.creatorLogo).fallback}
                        label={m.orgLabel}
                        color={color}
                        size={16}
                      />
                      <span className="truncate text-[11px] font-semibold text-[#F4F1EA]">
                        {m.shortName}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10.5px] font-bold tabular-nums text-[#F4F1EA]">
                      {readout}
                    </span>
                  </div>
                  <div className="hw-tick-track mt-1 h-[4px] w-full overflow-hidden bg-[#0A0A09]">
                    <div
                      className="sd-bar-fill h-full w-full"
                      style={{
                        transform: `scaleX(${Math.max(0.02, Math.min(1, pct / 100))})`,
                        backgroundColor: m.rank === 1 ? '#FF4D1C' : color
                      }}
                    />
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
