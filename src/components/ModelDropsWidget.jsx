import React, { useMemo, useState } from 'react';
import { Rocket, ExternalLink } from 'lucide-react';
import { formatContext, formatParams, formatPrice, getOrgStyle, openExternal } from '../lib/format';

export default function ModelDropsWidget({ epoch, openrouter }) {
  const [sourceTab, setSourceTab] = useState('epoch'); // epoch | openrouter

  const epochDrops = useMemo(() => (epoch?.recentDrops || []).slice(0, 12), [epoch]);
  const orDrops = useMemo(() => {
    return [...(openrouter?.models || [])]
      .sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0))
      .slice(0, 12);
  }, [openrouter]);

  return (
    <section className="mc-card mc-card-hover flex h-full flex-col rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/12 text-violet-300">
            <Rocket className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[14px] font-bold text-white">Frontier Model Radar</h2>
            <p className="font-mono text-[10px] text-slate-400">
              Latest notable releases & API drops
            </p>
          </div>
        </div>

        <div className="flex rounded-lg border border-white/[0.08] bg-obsidian-950/60 p-0.5 font-mono text-[10px]">
          <button
            onClick={() => setSourceTab('epoch')}
            className={`rounded-md px-2 py-1 font-semibold transition ${
              sourceTab === 'epoch' ? 'bg-violet-500/25 text-violet-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            Epoch
          </button>
          <button
            onClick={() => setSourceTab('openrouter')}
            className={`rounded-md px-2 py-1 font-semibold transition ${
              sourceTab === 'openrouter' ? 'bg-violet-500/25 text-violet-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            API
          </button>
        </div>
      </div>

      <div className="mt-3.5 flex-1 space-y-2 overflow-y-auto pr-1">
        {sourceTab === 'epoch' ? (
          epochDrops.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-slate-500">Loading Epoch AI releases...</div>
          ) : (
            epochDrops.map((m) => {
              const st = getOrgStyle(m.orgLabel);
              const params = formatParams(m.parameters);
              return (
                <div
                  key={`${m.publicationDate}-${m.model}`}
                  className="rounded-xl border border-white/[0.05] bg-obsidian-950/45 p-2.5 transition hover:border-white/15"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold text-slate-100">{m.model}</span>
                        {m.link && (
                          <button
                            onClick={() => openExternal(m.link)}
                            className="shrink-0 text-slate-500 hover:text-cyan-300"
                            title="Open paper/release link"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className={st.text}>{m.orgLabel}</span>
                        {params && (
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-slate-300">
                            {params}
                          </span>
                        )}
                        {m.openWeights && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
                            Open
                          </span>
                        )}
                        {m.frontierModel && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                            Frontier
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">{m.publicationDate}</span>
                  </div>
                </div>
              );
            })
          )
        ) : orDrops.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-slate-500">Loading OpenRouter drops...</div>
        ) : (
          orDrops.map((m) => {
            const st = getOrgStyle(m.provider);
            const dateStr = m.createdAt ? m.createdAt.slice(0, 10) : '';
            return (
              <div
                key={m.id}
                className="rounded-xl border border-white/[0.05] bg-obsidian-950/45 p-2.5 transition hover:border-white/15"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold text-slate-100" title={m.id}>
                      {m.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className={st.text}>{m.provider}</span>
                      <span className="rounded bg-cyan-500/12 px-1.5 py-0.5 font-mono text-[9.5px] text-cyan-300">
                        {formatContext(m.contextLength)} ctx
                      </span>
                      <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[9.5px] text-emerald-300">
                        {formatPrice(m.blendedPer1M)}/1M
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[9.5px] text-slate-500">{dateStr}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
