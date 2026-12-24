import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  EyeOff,
  ArrowUpRight,
  Search,
  RotateCcw,
  MessageSquare
} from 'lucide-react';
import { getDomainFavicon } from '../lib/logos';
import { formatRelativeTime, openExternal } from '../lib/format';

function NewsThumbnail({ imageUrl, source, url, category }) {
  const [failed, setFailed] = useState(false);
  const favicon = getDomainFavicon(url, 64);
  const showImg = Boolean(imageUrl && !failed);

  return (
    <div
      className="relative h-[64px] w-[82px] shrink-0 overflow-hidden border sm:h-[82px] sm:w-[116px]"
      style={{
        borderColor: 'var(--sd-rule-soft)',
        backgroundColor: 'var(--sd-surface-alt)'
      }}
    >
      {showImg ? (
        <img
          src={imageUrl}
          alt={source}
          width={116}
          height={82}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center">
          <div className="absolute inset-x-0 top-0 h-[2px] bg-[#FF4D1C]/70" />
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
            className="line-clamp-2 font-mono text-[7.5px] font-bold uppercase leading-tight tracking-[0.08em]"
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

  return (
    <section className="flex flex-col">
      {/* Column Masthead */}
      <div
        className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2"
        style={{ borderColor: 'var(--sd-rule)' }}
      >
        <div className="flex items-baseline gap-2">
          <h2 className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]">
            Zero-Click Dispatch
          </h2>
          <span
            className="font-mono text-[9.5px] uppercase tracking-[0.1em]"
            style={{ color: 'var(--sd-ink-muted)' }}
          >
            {filtered.length} briefed
          </span>
        </div>

        {/* Underline Tabs */}
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] sm:gap-3">
          {[
            { id: 'ALL', label: 'ALL' },
            { id: 'MUST', label: `SIGNAL 8+ (${mustCount})` },
            { id: 'SAVED', label: `SAVED (${bmSet.size})` }
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`border-b-2 pb-0.5 transition ${
                filter === t.id
                  ? 'border-[#FF4D1C] text-[#FF4D1C]'
                  : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Category Rail */}
      <div className="mb-4 flex flex-col gap-2">
        <div
          className="flex items-center gap-2 border px-2.5 py-1.5"
          style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}
        >
          <Search className="h-3.5 w-3.5 opacity-50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter summaries, sources, keywords..."
            className="w-full bg-transparent font-mono text-[11px] outline-none placeholder:opacity-50"
          />
          {hiddenCount > 0 && (
            <button
              onClick={() => (onClearDismissed ? onClearDismissed() : dismissedIds.forEach((id) => onDismiss?.(id, false)))}
              className="flex shrink-0 items-center gap-1 font-mono text-[9px] uppercase text-[#FF4D1C] hover:underline"
              title="Restore dismissed articles"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              {hiddenCount}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`px-2 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] transition ${
                category === c
                  ? 'bg-[#151412] text-[#F4F1EA]'
                  : 'border opacity-65 hover:opacity-100'
              }`}
              style={category === c ? undefined : { borderColor: 'var(--sd-rule-soft)' }}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Editorial Dispatch Articles */}
      {filtered.length === 0 ? (
        <div
          className="border py-12 text-center font-mono text-[11px]"
          style={{ borderColor: 'var(--sd-rule-soft)', color: 'var(--sd-ink-muted)' }}
        >
          No dispatches match the active filter.
        </div>
      ) : (
        <div className="divide-y" style={{ borderColor: 'var(--sd-rule-soft)' }}>
          {filtered.map((a, idx) => {
            const isBookmarked = bmSet.has(a.id);
            const isHot = (a.signalScore || 0) >= 8;
            return (
              <article
                key={a.id}
                className={`${idx >= 2 ? 'cv-news-item ' : ''}group py-4 first:pt-1`}
                style={{ borderColor: 'var(--sd-rule-soft)' }}
              >
                {/* Metadata Rail */}
                <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.12em]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#FF4D1C] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="opacity-35">/</span>
                    <span className="font-semibold" style={{ color: 'var(--sd-ink)' }}>
                      {a.category}
                    </span>
                    <span className="opacity-35">·</span>
                    <span className="inline-flex items-center gap-1" style={{ color: 'var(--sd-ink-muted)' }}>
                      {getDomainFavicon(a.url, 32) && (
                        <img
                          src={getDomainFavicon(a.url, 32)}
                          alt=""
                          width={12}
                          height={12}
                          loading="lazy"
                          decoding="async"
                          className="h-3 w-3 rounded-[2px] object-contain"
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                      )}
                      {a.source} · {formatRelativeTime(a.publishedAt)}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums ${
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
                    <h3 className="font-serif text-[17.5px] font-semibold leading-[1.2] tracking-[-0.015em]">
                      {a.title}
                    </h3>

                    {/* Why It Matters Left-Rule Callout */}
                    {a.whyItMatters && (
                      <p
                        className="mt-2 border-l-2 pl-2.5 text-[12px] font-medium leading-[1.4]"
                        style={{
                          borderColor: isHot ? '#FF4D1C' : 'var(--sd-rule)',
                          color: 'var(--sd-ink)'
                        }}
                      >
                        <span className="mr-1.5 font-mono text-[8.5px] font-bold uppercase tracking-[0.1em] text-[#FF4D1C]">
                          Impact:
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
                    className="mt-2.5 space-y-1.5 text-[12px] leading-[1.45]"
                    style={{ color: 'var(--sd-ink-secondary)' }}
                  >
                    {a.bullets.map((b, bi) => (
                      <li key={bi} className="flex items-start gap-2">
                        <span className="mt-[7px] h-1 w-1 shrink-0 bg-[#FF4D1C]" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Footer Action Strip */}
                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 font-mono text-[9px] uppercase tracking-[0.1em]"
                  style={{ color: 'var(--sd-ink-muted)' }}
                >
                  <span>
                    {a.summarizedBy === 'agy' ? '● ANTIGRAVITY SUMMARY' : '○ EXCERPT SUMMARY'}
                  </span>
                  <div className="flex items-center gap-2">
                    {onAskAboutArticle && (
                      <button
                        onClick={() => onAskAboutArticle(a)}
                        className="flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#059669] opacity-85 transition hover:border-[#10B981] hover:opacity-100"
                        style={{ borderColor: 'var(--sd-rule-soft)' }}
                        title="Ask local Antigravity about this story"
                      >
                        <MessageSquare className="h-2.5 w-2.5" />
                        ASK AGY
                      </button>
                    )}
                    <button
                      onClick={() => onBookmark?.(a.id)}
                      className={`p-1 transition hover:opacity-100 ${
                        isBookmarked ? 'text-[#FF4D1C] opacity-100' : 'opacity-55'
                      }`}
                      title={isBookmarked ? 'Remove bookmark' : 'Save dispatch'}
                    >
                      <Bookmark className="h-3.5 w-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      onClick={() => onDismiss?.(a.id, true)}
                      className="p-1 opacity-45 transition hover:text-[#DC2626] hover:opacity-100"
                      title="Dismiss story"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                    {a.url && (
                      <button
                        onClick={() => openExternal(a.url)}
                        className="flex items-center gap-0.5 font-semibold opacity-75 transition hover:text-[#FF4D1C] hover:opacity-100"
                        title="Open original article in browser"
                      >
                        SOURCE
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});

export default NewsFeedWidget;
