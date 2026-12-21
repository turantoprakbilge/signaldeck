import React, { useMemo, useState } from 'react';
import { Trophy, Search, TrendingUp, TrendingDown, Sparkles } from 'lucide-react';
import { getOrgStyle } from '../lib/format';

export default function LMArenaWidget({ data }) {
  const [selectedOrg, setSelectedOrg] = useState('All');
  const [query, setQuery] = useState('');
  const [showCount, setShowCount] = useState(14);

  const models = data?.models || [];

  const orgOptions = useMemo(() => {
    const counts = new Map();
    for (const m of models) {
      counts.set(m.orgLabel, (counts.get(m.orgLabel) || 0) + 1);
    }
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name]) => name);
    return ['All', ...top];
  }, [models]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (selectedOrg !== 'All' && m.orgLabel !== selectedOrg) return false;
      if (q && !m.model.toLowerCase().includes(q) && !m.orgLabel.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [models, selectedOrg, query]);

  const visible = filtered.slice(0, showCount);
  const maxElo = models[0]?.rating || 1500;
  const minElo = useMemo(() => {
    if (visible.length === 0) return 1300;
    const low = Math.min(...visible.map((m) => m.rating));
    return Math.floor((low - 18) / 10) * 10;
  }, [visible]);

  const medalClass = (rank) => {
    if (rank === 1) return 'border-amber-400/50 bg-amber-400/20 text-amber-200';
    if (rank === 2) return 'border-slate-300/40 bg-slate-300/15 text-slate-200';
    if (rank === 3) return 'border-orange-400/40 bg-orange-500/15 text-orange-200';
    return 'border-white/10 bg-white/[0.04] text-slate-400';
  };

  return (
    <section className="mc-card mc-card-hover flex h-full flex-col rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/12 text-amber-300">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[14px] font-bold text-white">LMArena Frontier Leaderboard</h2>
            <p className="font-mono text-[10px] text-slate-400">
              {data?.snapshotDate ? `Snapshot ${data.snapshotDate}` : 'Loading...'}
              {data?.previousDate ? ` vs ${data.previousDate}` : ''}
              {data?.totalModels ? ` · ${data.totalModels} models` : ''}
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter model..."
            className="w-36 rounded-lg border border-white/10 bg-obsidian-950/70 py-1 pl-8 pr-2.5 text-[11.5px] text-slate-200 placeholder-slate-500 focus:border-cyan-400/40 focus:outline-none"
          />
        </div>
      </div>

      {/* Lab filter pills */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {orgOptions.map((org) => (
          <button
            key={org}
            onClick={() => setSelectedOrg(org)}
            className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition ${
              selectedOrg === org
                ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                : 'border-white/[0.08] bg-obsidian-950/50 text-slate-400 hover:border-white/20 hover:text-slate-200'
            }`}
          >
            {org}
          </button>
        ))}
      </div>

      {/* Elo Bar List */}
      <div className="mt-3.5 flex-1 space-y-2 overflow-y-auto pr-1">
        {visible.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-slate-500">
            No matching LMArena models found.
          </div>
        ) : (
          visible.map((m) => {
            const st = getOrgStyle(m.orgLabel);
            const pct = Math.max(6, Math.min(100, ((m.rating - minElo) / Math.max(10, maxElo - minElo)) * 100));
            return (
              <div
                key={m.model}
                className="group rounded-xl border border-white/[0.05] bg-obsidian-950/45 px-3 py-2 transition hover:border-white/15 hover:bg-obsidian-800/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`flex h-5 w-6 shrink-0 items-center justify-center rounded border font-mono text-[10px] font-bold tabular-nums ${medalClass(m.rank)}`}>
                      {m.rank}
                    </span>
                    <span className="truncate text-[12.5px] font-semibold text-slate-100">
                      {m.model}
                    </span>
                    <span className={`hidden shrink-0 rounded border px-1.5 py-0.5 text-[9.5px] font-medium sm:inline ${st.bg} ${st.text} ${st.border}`}>
                      {m.orgLabel}
                    </span>
                    {m.isNew && (
                      <span className="flex shrink-0 items-center gap-0.5 rounded bg-cyan-500/20 px-1 py-0.5 font-mono text-[8.5px] font-bold uppercase text-cyan-300">
                        <Sparkles className="h-2.5 w-2.5" />NEW
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {m.deltaRating !== null && m.deltaRating !== 0 && (
                      <span
                        className={`flex items-center gap-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                          m.deltaRating > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {m.deltaRating > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        {m.deltaRating > 0 ? `+${m.deltaRating}` : m.deltaRating}
                      </span>
                    )}
                    <span className="font-mono text-[13px] font-bold tabular-nums text-white">
                      {m.rating.toFixed(1)}
                    </span>
                  </div>
                </div>

                {/* Animated Elo Bar */}
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{ width: `${pct}%`, backgroundColor: st.bar }}
                    />
                  </div>
                  <span className="w-[74px] text-right font-mono text-[9.5px] tabular-nums text-slate-500">
                    {m.ci ? `±${m.ci}` : ''} {m.votes ? `${(m.votes / 1000).toFixed(0)}k v` : ''}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {filtered.length > showCount && (
        <button
          onClick={() => setShowCount((c) => c + 15)}
          className="mt-2.5 w-full rounded-lg border border-white/[0.08] bg-obsidian-950/50 py-1.5 font-mono text-[10.5px] font-medium text-slate-400 transition hover:border-white/20 hover:text-white"
        >
          Show more ({filtered.length - showCount} remaining)
        </button>
      )}
    </section>
  );
}
