import React, { useState } from 'react';
import { Code2, ExternalLink } from 'lucide-react';
import { getOrgStyle, openExternal } from '../lib/format';

export default function SweBenchWidget({ data }) {
  const boards = data?.leaderboards || {};
  const preferredOrder = ['Verified', 'Lite', 'Multilingual', 'Multimodal', 'Test'];
  const tabs = preferredOrder.filter((k) => Array.isArray(boards[k]) && boards[k].length > 0);
  const [activeTab, setActiveTab] = useState(tabs[0] || 'Verified');

  const currentTab = tabs.includes(activeTab) ? activeTab : tabs[0] || 'Verified';
  const rows = (boards[currentTab] || []).slice(0, 12);

  return (
    <section className="mc-card mc-card-hover flex h-full flex-col rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/12 text-cyan-300">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[14px] font-bold text-white">SWE-bench Coding Arena</h2>
            <p className="font-mono text-[10px] text-slate-400">
              Official GitHub leaderboard · {boards[currentTab]?.length || 0} entries
            </p>
          </div>
        </div>
      </div>

      {/* Board switcher tabs */}
      <div className="mt-3 flex flex-wrap gap-1 rounded-xl border border-white/[0.07] bg-obsidian-950/60 p-1">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              currentTab === tab
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/35'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Ranked gauges */}
      <div className="mt-3.5 flex-1 space-y-2 overflow-y-auto pr-1">
        {rows.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-slate-500">
            Waiting for SWE-bench data...
          </div>
        ) : (
          rows.map((m) => {
            const st = getOrgStyle(m.org);
            const pct = Math.max(0, Math.min(100, m.resolved));
            return (
              <div
                key={`${currentTab}-${m.rank}-${m.name}`}
                className="rounded-xl border border-white/[0.05] bg-obsidian-950/45 px-3 py-2 transition hover:border-white/15 hover:bg-obsidian-800/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-5 shrink-0 font-mono text-[10.5px] font-bold tabular-nums text-slate-400">
                      #{m.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold text-slate-100" title={m.name}>
                          {m.name}
                        </span>
                        {m.site && (
                          <button
                            onClick={() => openExternal(m.site)}
                            className="shrink-0 text-slate-500 hover:text-cyan-300"
                            title="Open submission site"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span className={`font-medium ${st.text}`}>{m.org}</span>
                        {m.date && <span className="font-mono">{m.date}</span>}
                        {m.osModel && (
                          <span className="rounded bg-violet-500/15 px-1 font-mono text-[8.5px] text-violet-300">
                            OPEN
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[13.5px] font-bold tabular-nums text-emerald-300">
                    {m.resolved.toFixed(1)}%
                  </span>
                </div>

                {/* Progress Gauge */}
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${st.bar}, #10B981)`
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
