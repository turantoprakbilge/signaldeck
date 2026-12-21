import React, { useEffect, useState } from 'react';
import { Trophy, Code2, X, ExternalLink } from 'lucide-react';
import { getOrgStyle } from '../lib/format';

export default function FloatingBenchmarksWidget() {
  const [data, setData] = useState(null);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;
    api.getData().then((d) => d && setData(d));
    const unsub = api.onDataUpdated((d) => setData(d));
    return () => unsub && unsub();
  }, []);

  const topArena = (data?.benchmarks?.lmarena?.models || []).slice(0, 5);
  const topSwe = (data?.benchmarks?.swebench?.leaderboards?.Verified || []).slice(0, 5);

  const openMain = () => window.signalDeck?.windowControl('open-main');
  const closeSelf = () => window.signalDeck?.windowControl('close-widget');

  return (
    <div className="floating-glass flex h-screen w-screen flex-col overflow-hidden rounded-2xl text-slate-100">
      {/* Drag Handle Header */}
      <div className="drag-region flex shrink-0 items-center justify-between border-b border-white/[0.08] px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-signal-cyan shadow-[0_0_8px_#22D3EE]" />
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-widest text-white">
            Benchmark Pulse
          </span>
        </div>
        <div className="no-drag flex items-center gap-1">
          <button
            onClick={openMain}
            title="Open SignalDeck"
            className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-cyan-300"
          >
            <ExternalLink className="h-3 w-3" />
          </button>
          <button
            onClick={closeSelf}
            title="Hide floating widget"
            className="rounded p-1 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div
        onClick={openMain}
        className="flex flex-1 cursor-pointer flex-col justify-between gap-3 overflow-y-auto px-3 py-2.5"
        title="Click to open SignalDeck"
      >
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
              <Trophy className="h-3 w-3" />
              <span>LMArena Top 5</span>
            </div>
            <span className="font-mono text-[9px] text-slate-500">
              {data?.benchmarks?.lmarena?.snapshotDate || ''}
            </span>
          </div>
          <div className="space-y-1">
            {topArena.length === 0 ? (
              <div className="py-2 text-[11px] text-slate-500">Loading Elo rankings...</div>
            ) : (
              topArena.map((m) => {
                const st = getOrgStyle(m.orgLabel);
                return (
                  <div
                    key={m.model}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2 py-1 hover:bg-white/[0.06]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="w-4 font-mono text-[10px] font-bold text-amber-300">
                        {m.rank}
                      </span>
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: st.dot }}
                      />
                      <span className="truncate text-[11px] font-medium text-slate-100">
                        {m.model}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {m.deltaRating !== null && m.deltaRating !== 0 && (
                        <span
                          className={`font-mono text-[9px] ${
                            m.deltaRating > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {m.deltaRating > 0 ? `+${m.deltaRating}` : m.deltaRating}
                        </span>
                      )}
                      <span className="font-mono text-[11px] font-bold tabular-nums text-white">
                        {m.rating.toFixed(1)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="border-t border-white/[0.07] pt-2">
          <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-cyan-300">
            <Code2 className="h-3 w-3" />
            <span>SWE-bench Verified Top 5</span>
          </div>
          <div className="space-y-1">
            {topSwe.length === 0 ? (
              <div className="py-2 text-[11px] text-slate-500">Loading pass rates...</div>
            ) : (
              topSwe.map((m) => (
                <div
                  key={`${m.rank}-${m.name}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2 py-1 hover:bg-white/[0.06]"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="w-4 font-mono text-[10px] font-bold text-cyan-300">
                      {m.rank}
                    </span>
                    <span className="truncate text-[11px] text-slate-200">{m.name}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-emerald-300">
                    {m.resolved.toFixed(1)}%
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
