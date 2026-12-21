import React, { useMemo, useState } from 'react';
import {
  Newspaper,
  Search,
  Bookmark,
  EyeOff,
  ExternalLink,
  Flame,
  ChevronDown,
  ChevronUp,
  Sparkles,
  MessageSquare
} from 'lucide-react';
import { CATEGORY_STYLES, formatRelativeTime, openExternal } from '../lib/format';

const CATEGORIES = ['All', 'AI Models', 'DevTools', 'Hardware', 'Open Source', 'Industry', 'Research'];

function signalBadgeClass(score) {
  if (score >= 8) return 'border-rose-400/40 bg-rose-500/20 text-rose-200';
  if (score >= 7) return 'border-amber-400/40 bg-amber-500/20 text-amber-200';
  if (score >= 5) return 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200';
  return 'border-white/10 bg-white/5 text-slate-400';
}

export default function NewsFeedWidget({
  articles,
  bookmarkedIds = [],
  dismissedIds = [],
  onBookmark,
  onDismiss
}) {
  const [filterMode, setFilterMode] = useState('all'); // all | mustknow | saved
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const bmSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);
  const disSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (articles || []).filter((a) => {
      if (filterMode !== 'saved' && disSet.has(a.id)) return false;
      if (filterMode === 'mustknow' && (a.signalScore || 0) < 7) return false;
      if (filterMode === 'saved' && !bmSet.has(a.id)) return false;
      if (category !== 'All' && a.category !== category) return false;
      if (q) {
        const hay = `${a.title} ${a.whyItMatters} ${(a.bullets || []).join(' ')} ${a.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, filterMode, category, query, bmSet, disSet]);

  const agyCount = (articles || []).filter((a) => a.summarizedBy === 'agy').length;

  return (
    <section className="mc-card flex flex-col rounded-2xl p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/12 text-amber-300">
            <Newspaper className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-bold text-white">Zero-Click Tech & AI News Feed</h2>
              <span className="flex items-center gap-1 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-cyan-300">
                <Sparkles className="h-2.5 w-2.5" />
                {agyCount}/{(articles || []).length} agy-briefed
              </span>
            </div>
            <p className="font-mono text-[10px] text-slate-400">
              Full article takeaways synthesized locally so you never need to click through
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stories & facts..."
            className="w-52 rounded-lg border border-white/10 bg-obsidian-950/70 py-1.5 pl-8 pr-3 text-[12px] text-slate-200 placeholder-slate-500 focus:border-amber-400/45 focus:outline-none"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'all', label: 'All' },
            { key: 'mustknow', label: 'Must-Know (≥7)' },
            { key: 'saved', label: `Saved (${bookmarkedIds.length})` }
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilterMode(tab.key)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                filterMode === tab.key
                  ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                  : 'bg-obsidian-950/60 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <span className="mx-1 h-4 w-px bg-white/10" />

          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition ${
                category === cat
                  ? 'border-cyan-400/45 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/[0.07] bg-obsidian-950/40 text-slate-400 hover:border-white/20 hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Article Cards Grid */}
      {filtered.length === 0 ? (
        <div className="py-12 text-center text-[13px] text-slate-500">
          No stories match the active filter.
        </div>
      ) : (
        <div className="mt-4 grid gap-3.5 lg:grid-cols-2">
          {filtered.map((a) => {
            const isSaved = bmSet.has(a.id);
            const isExpanded = expandedId === a.id;
            const catClass = CATEGORY_STYLES[a.category] || CATEGORY_STYLES.Industry;
            return (
              <article
                key={a.id}
                className="group flex flex-col justify-between rounded-xl border border-white/[0.08] bg-obsidian-950/55 p-4 transition hover:border-white/18 hover:bg-obsidian-800/55"
              >
                <div>
                  {/* Meta row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${signalBadgeClass(a.signalScore)}`}
                      >
                        {a.signalScore >= 8 && <Flame className="h-2.5 w-2.5" />}
                        {a.signalScore}/10
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${catClass}`}>
                        {a.category}
                      </span>
                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-slate-300">
                        {a.source}
                      </span>
                      {a.summarizedBy === 'fallback' && (
                        <span className="rounded border border-slate-600/40 bg-slate-700/30 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                          snippet
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {formatRelativeTime(a.publishedAt)}
                    </span>
                  </div>

                  {/* Headline */}
                  <h3 className="mt-2.5 text-[14.5px] font-bold leading-snug text-white">
                    {a.title}
                  </h3>

                  {/* Why It Matters Highlight */}
                  <div className="mt-2 rounded-lg border-l-2 border-amber-400 bg-amber-500/[0.07] px-3 py-2 text-[12px] leading-relaxed text-amber-100/95">
                    <span className="mr-1.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                      Why it matters:
                    </span>
                    {a.whyItMatters}
                  </div>

                  {/* Antigravity synthesized bullets */}
                  <ul className="mt-2.5 space-y-1.5">
                    {(isExpanded ? a.bullets : (a.bullets || []).slice(0, 3)).map((b, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-[12px] leading-relaxed text-slate-300">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400/70" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>

                  {isExpanded && (a.points || a.comments) && (
                    <div className="mt-2.5 flex items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-1.5 font-mono text-[10.5px] text-slate-400">
                      {a.points ? <span>▲ {a.points} HN points</span> : null}
                      {a.comments ? (
                        <button
                          onClick={() => openExternal(a.hnUrl || a.url)}
                          className="flex items-center gap-1 hover:text-cyan-300"
                        >
                          <MessageSquare className="h-3 w-3" />
                          {a.comments} comments
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onBookmark(a.id)}
                      className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                        isSaved
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'text-slate-400 hover:bg-white/[0.07] hover:text-white'
                      }`}
                      title={isSaved ? 'Remove bookmark' : 'Bookmark story'}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-amber-300' : ''}`} />
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                    <button
                      onClick={() => onDismiss(a.id, !disSet.has(a.id))}
                      className="rounded-md p-1.5 text-slate-500 transition hover:bg-white/[0.07] hover:text-rose-300"
                      title={disSet.has(a.id) ? 'Restore story' : 'Dismiss story'}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                    {(a.points || a.comments) && (
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : a.id)}
                        className="flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[10.5px] text-slate-400 hover:bg-white/[0.06] hover:text-white"
                      >
                        {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        <span>Details</span>
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => openExternal(a.url)}
                    className="flex items-center gap-1 rounded-md border border-white/10 bg-obsidian-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200"
                  >
                    <span>Open Original</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
