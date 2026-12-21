import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X, ExternalLink, Flame } from 'lucide-react';
import { CATEGORY_STYLES } from '../lib/format';

export default function FloatingNewsWidget() {
  const [articles, setArticles] = useState([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;
    const apply = (d) => {
      const list = [...(d?.news || [])].sort((a, b) => (b.signalScore || 0) - (a.signalScore || 0));
      setArticles(list);
      setIndex(0);
    };
    api.getData().then((d) => d && apply(d));
    const unsub = api.onDataUpdated((d) => apply(d));
    return () => unsub && unsub();
  }, []);

  useEffect(() => {
    if (paused || articles.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % articles.length);
    }, 9000);
    return () => clearInterval(timer);
  }, [paused, articles.length]);

  const current = articles[index] || null;
  const openMain = () => window.signalDeck?.windowControl('open-main');
  const closeSelf = () => window.signalDeck?.windowControl('close-widget');

  const prev = (e) => {
    e.stopPropagation();
    if (articles.length === 0) return;
    setIndex((i) => (i - 1 + articles.length) % articles.length);
  };
  const next = (e) => {
    e.stopPropagation();
    if (articles.length === 0) return;
    setIndex((i) => (i + 1) % articles.length);
  };

  return (
    <div className="floating-glass flex h-screen w-screen flex-col overflow-hidden rounded-2xl text-slate-100">
      {/* Header */}
      <div className="drag-region flex shrink-0 items-center justify-between border-b border-white/[0.08] px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-signal-amber shadow-[0_0_8px_#F59E0B]" />
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-widest text-white">
            News Flash
          </span>
          {articles.length > 0 && (
            <span className="font-mono text-[9.5px] tabular-nums text-slate-400">
              {index + 1}/{articles.length}
            </span>
          )}
        </div>
        <div className="no-drag flex items-center gap-0.5">
          <button
            onClick={prev}
            title="Previous headline"
            className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPaused((p) => !p);
            }}
            title={paused ? 'Resume cycling' : 'Pause cycling'}
            className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-amber-300"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          </button>
          <button
            onClick={next}
            title="Next headline"
            className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={openMain}
            title="Open SignalDeck"
            className="ml-1 rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-cyan-300"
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

      {/* Headline Card */}
      <div
        onClick={openMain}
        className="flex flex-1 cursor-pointer flex-col justify-between overflow-hidden px-3.5 py-3"
        title="Click to open full briefing in SignalDeck"
      >
        {current ? (
          <>
            <div>
              <div className="mb-1.5 flex items-center gap-1.5">
                <span className="inline-flex items-center gap-0.5 rounded-full border border-rose-400/35 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-rose-200">
                  {current.signalScore >= 8 && <Flame className="h-2.5 w-2.5" />}
                  {current.signalScore}/10
                </span>
                <span
                  className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-medium ${
                    CATEGORY_STYLES[current.category] || CATEGORY_STYLES.Industry
                  }`}
                >
                  {current.category}
                </span>
                <span className="truncate font-mono text-[9.5px] text-slate-400">
                  {current.source}
                </span>
              </div>
              <h3 className="line-clamp-2 text-[13px] font-bold leading-snug text-white">
                {current.title}
              </h3>
              <p className="mt-1.5 line-clamp-3 border-l-2 border-amber-400/80 pl-2 text-[11px] leading-relaxed text-amber-100/90">
                {current.whyItMatters}
              </p>
            </div>

            {/* Progress dots */}
            <div className="mt-2 flex items-center justify-between">
              <div className="flex gap-1">
                {articles.slice(0, 8).map((a, i) => (
                  <span
                    key={a.id}
                    className={`h-1 rounded-full transition-all ${
                      i === index ? 'w-4 bg-signal-amber' : 'w-1.5 bg-white/15'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                {current.summarizedBy === 'agy' ? 'agy brief' : 'snippet'}
              </span>
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-[12px] text-slate-400">
            Waiting for summarized headlines...
          </div>
        )}
      </div>
    </div>
  );
}
