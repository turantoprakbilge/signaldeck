import React from 'react';
import { Flame, Trophy, Code2, Zap } from 'lucide-react';
import { openExternal } from '../lib/format';

export default function SignalTicker({ lmarena, swebench, news }) {
  const items = [];

  const topArena = (lmarena?.models || []).slice(0, 4);
  topArena.forEach((m) => {
    items.push({
      id: `lm-${m.model}`,
      type: 'arena',
      label: `ARENA #${m.rank}`,
      text: `${m.model}`,
      metric: `${m.rating} Elo`,
      delta: m.deltaRating
    });
  });

  const topSwe = (swebench?.leaderboards?.Verified || []).slice(0, 3);
  topSwe.forEach((m) => {
    items.push({
      id: `swe-${m.name}`,
      type: 'swe',
      label: `SWE #${m.rank}`,
      text: `${m.name}`,
      metric: `${m.resolved}%`
    });
  });

  const hotNews = [...(news || [])]
    .sort((a, b) => (b.signalScore || 0) - (a.signalScore || 0))
    .slice(0, 5);
  hotNews.forEach((n) => {
    items.push({
      id: `news-${n.id}`,
      type: 'news',
      label: `SIG ${n.signalScore}/10`,
      signalScore: n.signalScore,
      text: n.title,
      url: n.url
    });
  });

  if (items.length === 0) return null;

  const renderChip = (item, key) => {
    if (item.type === 'arena') {
      return (
        <div key={key} className="flex shrink-0 items-center gap-2 border-r border-white/[0.06] pr-5">
          <Trophy className="h-3 w-3 text-signal-amber" />
          <span className="font-mono text-[10px] font-semibold text-amber-300">{item.label}</span>
          <span className="text-[11px] font-medium text-slate-200">{item.text}</span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-cyan-300">{item.metric}</span>
          {item.delta !== null && item.delta !== 0 && (
            <span className={`font-mono text-[10px] ${item.delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {item.delta > 0 ? `+${item.delta}` : item.delta}
            </span>
          )}
        </div>
      );
    }
    if (item.type === 'swe') {
      return (
        <div key={key} className="flex shrink-0 items-center gap-2 border-r border-white/[0.06] pr-5">
          <Code2 className="h-3 w-3 text-signal-cyan" />
          <span className="font-mono text-[10px] font-semibold text-cyan-300">{item.label}</span>
          <span className="text-[11px] font-medium text-slate-200">{item.text}</span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-300">{item.metric}</span>
        </div>
      );
    }
    return (
      <button
        key={key}
        onClick={() => openExternal(item.url)}
        className="flex shrink-0 items-center gap-2 border-r border-white/[0.06] pr-5 transition hover:text-white"
      >
        {item.signalScore >= 8 ? <Flame className="h-3 w-3 text-signal-coral" /> : <Zap className="h-3 w-3 text-signal-amber" />}
        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-300">
          {item.label}
        </span>
        <span className="max-w-[320px] truncate text-[11px] text-slate-300 hover:text-white">
          {item.text}
        </span>
      </button>
    );
  };

  return (
    <div className="flex h-8 shrink-0 items-center overflow-hidden border-b border-white/[0.06] bg-obsidian-900/95">
      <div className="flex h-full shrink-0 items-center gap-1.5 border-r border-white/[0.08] bg-gradient-to-r from-amber-500/20 to-amber-500/5 px-3">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal-amber" />
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300">
          Wire
        </span>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="ticker-track flex w-max animate-ticker items-center gap-5 pl-5">
          {items.map((it) => renderChip(it, `a-${it.id}`))}
          {items.map((it) => renderChip(it, `b-${it.id}`))}
        </div>
      </div>
    </div>
  );
}
