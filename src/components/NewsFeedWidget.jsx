import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  EyeOff,
  ArrowUpRight,
  Search,
  RotateCcw,
  MessageSquare,
  X
} from 'lucide-react';
import { getDomainFavicon } from '../lib/logos';
import { formatRelativeTime, openExternal } from '../lib/format';
import { NewsSkeleton } from './SkeletonBlock';

function NewsThumbnail({ imageUrl, source, url, category }) {
  const [failed, setFailed] = useState(false);
  const favicon = getDomainFavicon(url, 64);
  const showImg = Boolean(imageUrl && !failed);

  return (
    <div
      className="relative aspect-[16/10] w-[92px] shrink-0 overflow-hidden border sm:w-[124px]"
      style={{
        borderColor: 'var(--sd-rule-soft)',
        backgroundColor: 'var(--sd-surface-alt)'
      }}
    >
      {showImg ? (
        <img
          src={imageUrl}
          alt={source}
          width={124}
          height={78}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center">
          <div className="absolute inset-x-0 top-0 h-[2px] bg-[#FF4D1C]/80" aria-hidden="true" />
          {favicon && (
            <img
              src={favicon}
              alt=""
              width={20}
              height={20}
              loading="lazy"
              decoding="async"
              className="h-5 w-5 rounded-[2px] object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
          <span
            className="line-clamp-2 font-mono text-[9px] font-bold uppercase leading-tight tracking-[0.06em]"
            style={{ color: 'var(--sd-ink-muted)' }}
          >
            {category || source}
          </span>
        </div>
      )}
    </div>
  );
}

const CATEGORIES = ['ALL', 'AI Models', 'DevTools', 'Hardware', 'Open Source', 'Industry', 'Research'];

const NewsFeedWidget = React.memo(function NewsFeedWidget({
  articles = [],
  loading = false,
  bookmarkedIds = [],
  dismissedIds = [],
  onBookmark,
  onDismiss,
  onClearDismissed,
  onAskAboutArticle
}) {
  const [filter, setFilter] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [query, setQuery] = useState('');
  const tabRefs = useRef([]);

  const bmSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);
  const disSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (filter === 'SAVED') {
        if (!bmSet.has(a.id)) return false;
      } else {
        if (disSet.has(a.id)) return false;
        if (filter === 'MUST' && (a.signalScore || 0) < 8) return false;
      }
      if (category !== 'ALL' && a.category !== category) return false;
      if (q) {
        const hay = `${a.title} ${a.whyItMatters} ${(a.bullets || []).join(' ')} ${a.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, filter, category, query, bmSet, disSet]);

  const mustCount = useMemo(
    () => articles.filter((a) => !disSet.has(a.id) && (a.signalScore || 0) >= 8).length,
    [articles, disSet]
  );
  const hiddenCount = useMemo(
    () => articles.filter((a) => disSet.has(a.id)).length,
    [articles, disSet]
  );

  const newsTabs = useMemo(() => [
    { id: 'ALL', label: 'All' },
    { id: 'MUST', label: `Signal 8+ (${mustCount})` },
    { id: 'SAVED', label: `Saved (${bmSet.size})` }
  ], [mustCount, bmSet.size]);

  const handleTabKeyDown = (e, idx) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % newsTabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + newsTabs.length) % newsTabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = newsTabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      setFilter(newsTabs[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const hasActiveFilters = filter !== 'ALL' || category !== 'ALL' || query.trim().length > 0;

  return (
    <section className="sd-editorial-card sd-stage-card flex flex-col overflow-hidden">
      <div className="p-3.5 sm:p-4">
        {/* Column Masthead */}
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5"
          style={{ borderColor: 'var(--sd-rule)' }}
        >
          <div className="flex items-baseline gap-2">
            <h2 className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em]">
              Zero-Click Dispatch
            </h2>
            <span
              className="font-mono text-[9.5px] uppercase tracking-[0.08em] tabular-nums"
              style={{ color: 'var(--sd-ink-muted)' }}
            >
              {filtered.length} briefed
            </span>
          </div>

          {/* Underline Tabs */}
          <div role="tablist" aria-label="News filter" className="flex flex-wrap items-center gap-3 font-mono text-[10px] font-semibold uppercase tracking-[0.09em]">
            {newsTabs.map((t, idx) => (
              <button
                key={t.id}
                ref={(el) => { tabRefs.current[idx] = el; }}
                type="button"
                role="tab"
                id={`sd-news-tab-${t.id}`}
                aria-selected={filter === t.id}
                aria-controls="sd-news-tabpanel"
                tabIndex={filter === t.id ? 0 : -1}
                onClick={() => setFilter(t.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`sd-underline-tab pb-1 ${
                  filter === t.id
                    ? 'is-active sd-text-accent'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Category Rail */}
        <div className="mb-3 flex flex-col gap-2.5">
          <div
            className="flex items-center gap-2 border px-2.5 py-2 focus-within:border-[#FF4D1C]"
            style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
          >
            <Search className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
            <label htmlFor="sd-news-search" className="sr-only">Filter news dispatches</label>
            <input
              id="sd-news-search"
              type="search"
              value={query}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter summaries, sources, keywords…"
              className="min-w-0 flex-1 bg-transparent font-mono text-[11px] outline-none placeholder:opacity-65"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="shrink-0 opacity-65 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => (onClearDismissed ? onClearDismissed() : dismissedIds.forEach((id) => onDismiss?.(id, false)))}
                className="flex shrink-0 items-center gap-1 border-l pl-2 font-mono text-[9.5px] font-bold uppercase sd-text-accent hover:underline"
                style={{ borderColor: 'var(--sd-rule-soft)' }}
                title="Restore dismissed articles"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{hiddenCount}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className={`sd-press-chip px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.07em] ${
                  category === c
                    ? 'sd-chip-active'
                    : 'border opacity-80 hover:opacity-100'
                }`}
                style={category === c ? undefined : { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Editorial Dispatch Articles */}
        <div id="sd-news-tabpanel" role="tabpanel" aria-labelledby={`sd-news-tab-${filter}`}>
          {loading && articles.length === 0 ? (
            <NewsSkeleton rows={3} />
          ) : filtered.length === 0 ? (
            <div
              key="empty"
              className="sd-panel-fade flex flex-col items-center gap-2.5 border border-dashed py-12 text-center"
              style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
            >
              <div className="font-mono text-[11px] font-semibold" style={{ color: 'var(--sd-ink-secondary)' }}>
                {filter === 'SAVED' ? 'No saved dispatches yet.' : 'No dispatches match these filters.'}
              </div>
              <div className="font-mono text-[10px]" style={{ color: 'var(--sd-ink-muted)' }}>
                {filter === 'SAVED'
                  ? 'Tap the bookmark icon on any story to pin it here.'
                  : 'Clear filters to return to the full dispatch wire.'}
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => { setFilter('ALL'); setCategory('ALL'); setQuery(''); }}
                  className="keycap-btn mt-1 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div key={`${filter}-${category}`} className="sd-panel-fade divide-y" style={{ borderColor: 'var(--sd-rule-soft)' }}>
              {filtered.map((a, idx) => {
                const isBookmarked = bmSet.has(a.id);
                const isHot = (a.signalScore || 0) >= 8;
                return (
                  <article
                    key={a.id}
                    className={`${idx >= 2 ? 'cv-news-item ' : ''}group -mx-2 px-2 py-4 first:pt-2`}
                    style={{ borderColor: 'var(--sd-rule-soft)' }}
                  >
                    {/* Metadata Rail */}
                    <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-[0.09em]">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="font-bold sd-text-accent tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="opacity-35" aria-hidden="true">/</span>
                        <span className="font-semibold" style={{ color: 'var(--sd-ink)' }}>
                          {a.category}
                        </span>
                        <span className="opacity-35" aria-hidden="true">·</span>
                        <span className="inline-flex min-w-0 items-center gap-1 truncate" style={{ color: 'var(--sd-ink-muted)' }}>
                          {getDomainFavicon(a.url, 32) && (
                            <img
                              src={getDomainFavicon(a.url, 32)}
                              alt=""
                              width={12}
                              height={12}
                              loading="lazy"
                              decoding="async"
                              className="h-3 w-3 shrink-0 rounded-[2px] object-contain"
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            />
                          )}
                          <span className="truncate">{a.source}</span>
                          <span>·</span>
                          <span className="shrink-0 tabular-nums">{formatRelativeTime(a.publishedAt)}</span>
                        </span>
                      </div>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tabular-nums ${
                          isHot ? 'signal-stamp-hot' : 'signal-stamp'
                        }`}
                      >
                        SIG {a.signalScore}/10
                      </span>
                    </div>

                    {/* Headline + Impact alongside framed Editorial Thumbnail */}
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        {/* Editorial Serif Headline */}
                        <h3 className="font-serif text-[17.5px] font-semibold leading-[1.22] tracking-[-0.015em] sm:text-[18.5px]">
                          {a.title}
                        </h3>

                        {/* Why It Matters Left-Rule Callout */}
                        {a.whyItMatters && (
                          <p
                            className="mt-2 border-l-2 pl-2.5 text-[12.5px] font-medium leading-[1.45]"
                            style={{
                              borderColor: isHot ? '#FF4D1C' : 'var(--sd-rule)',
                              color: 'var(--sd-ink)'
                            }}
                          >
                            <span className="mr-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] sd-text-accent">
                              Impact
                            </span>
                            {a.whyItMatters}
                          </p>
                        )}
                      </div>

                      <NewsThumbnail
                        imageUrl={a.imageUrl}
                        source={a.source}
                        url={a.url}
                        category={a.category}
                      />
                    </div>

                    {/* Concise Fact-Dense Bullets */}
                    {Array.isArray(a.bullets) && a.bullets.length > 0 && (
                      <ul
                        className="mt-2.5 space-y-1.5 text-[12.5px] leading-[1.48]"
                        style={{ color: 'var(--sd-ink-secondary)' }}
                      >
                        {a.bullets.map((b, bi) => (
                          <li key={bi} className="flex items-start gap-2">
                            <span aria-hidden="true" className="mt-[7.5px] h-1.5 w-1.5 shrink-0 bg-[#FF4D1C]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Footer Action Strip */}
                    <div
                      className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em]"
                      style={{ color: 'var(--sd-ink-muted)' }}
                    >
                      <span>
                        {a.summarizedBy === 'agy' ? 'Antigravity Summary' : 'Excerpt Summary'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {onAskAboutArticle && (
                          <button
                            type="button"
                            onClick={() => onAskAboutArticle(a)}
                            className="sd-press-chip flex items-center gap-1 border px-2 py-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.06em] sd-text-positive hover:border-[#10B981]"
                            style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)' }}
                            title="Ask local Antigravity about this story"
                          >
                            <MessageSquare className="h-3 w-3" aria-hidden="true" />
                            <span>Ask AGY</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onBookmark?.(a.id)}
                          aria-label={isBookmarked ? `Remove bookmark for ${a.title}` : `Save dispatch ${a.title}`}
                          aria-pressed={isBookmarked}
                          className={`p-1.5 transition-[color,opacity,transform] active:scale-90 hover:opacity-100 ${
                            isBookmarked ? 'sd-text-accent opacity-100' : 'opacity-70'
                          }`}
                          title={isBookmarked ? 'Remove bookmark' : 'Save dispatch'}
                        >
                          <Bookmark className="h-3.5 w-3.5" fill={isBookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismiss?.(a.id, true)}
                          aria-label={`Dismiss story ${a.title}`}
                          className="p-1.5 opacity-65 transition-[color,opacity,transform] active:scale-90 hover:sd-text-negative hover:opacity-100"
                          title="Dismiss story"
                        >
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {a.url && (
                          <button
                            type="button"
                            onClick={() => openExternal(a.url)}
                            className="flex items-center gap-0.5 px-1 py-1 font-semibold transition-colors hover:sd-text-accent"
                            style={{ color: 'var(--sd-ink)' }}
                            title="Open original article in browser"
                          >
                            <span>Source</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

export default NewsFeedWidget;
