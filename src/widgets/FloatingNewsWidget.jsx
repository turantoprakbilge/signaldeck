import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, ExternalLink, X } from 'lucide-react';
import { formatRelativeTime } from '../lib/format';

export default function FloatingNewsWidget() {
  const [data, setData] = useState(null);
  const [theme, setTheme] = useState('broadsheet');
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;
    Promise.all([api.getData(), api.getConfig()]).then(([d, c]) => {
      if (d) setData(d);
      if (c?.theme) setTheme(c.theme);
    });
    const u1 = api.onDataUpdated((d) => setData(d));
    const u2 = api.onConfigUpdated((c) => c?.theme && setTheme(c.theme));
    return () => {
      typeof u1 === 'function' && u1();
      typeof u2 === 'function' && u2();
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const articles = (data?.news || []).slice(0, 10);
  const current = articles.length > 0 ? articles[idx % articles.length] : null;

  useEffect(() => {
    if (paused || articles.length <= 1) return;
    let t = null;
    const start = () => {
      if (t || document.hidden) return;
      t = setInterval(() => setIdx((i) => (i + 1) % articles.length), 9000);
    };
    const stop = () => {
      if (t) {
        clearInterval(t);
        t = null;
      }
    };
    const onVis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [paused, articles.length]);

  const isHot = (current?.signalScore || 0) >= 8;

  return (
    <div className="h-screen w-screen bg-transparent p-1.5">
      <div className="floating-paper flex h-full w-full flex-col overflow-hidden">
        {/* Masthead Strip */}
        <div
          className="drag-region flex items-center justify-between border-b px-3 py-1.5"
          style={{ borderColor: 'var(--sd-rule)', backgroundColor: 'var(--sd-surface)' }}
        >
          <div className="flex items-center gap-2 font-mono text-[9px] font-bold uppercase tracking-[0.14em]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF4D1C]" />
            <span>Antigravity Brief</span>
            {current && (
              <span className={isHot ? 'signal-stamp-hot px-1' : 'signal-stamp px-1'}>
                {current.signalScore}/10
              </span>
            )}
          </div>
          <div className="no-drag flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('open-main')}
              className="p-1 opacity-70 transition hover:opacity-100"
              aria-label="Open SignalDeck"
              title="Open SignalDeck"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('close-widget')}
              className="p-1 opacity-70 transition hover:sd-text-accent hover:opacity-100"
              aria-label="Hide floating widget"
              title="Hide floating widget"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Editorial Index Card Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-2.5">
          {!current ? (
            <div className="py-8 text-center font-mono text-[10px]" style={{ color: 'var(--sd-ink-muted)' }}>
              Awaiting Antigravity summaries…
            </div>
          ) : (
            <div key={current.id} className="animate-fade-in">
              <div
                className="mb-1 font-mono text-[9px] uppercase tracking-[0.1em]"
                style={{ color: 'var(--sd-ink-muted)' }}
              >
                {current.category} · {current.source} · {formatRelativeTime(current.publishedAt)}
              </div>
              <div className="flex items-start gap-2.5">
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-3 font-serif text-[14.5px] font-bold leading-[1.2]">
                    {current.title}
                  </h3>
                </div>
                {current.imageUrl && (
                  <img
                    src={current.imageUrl}
                    alt=""
                    width={64}
                    height={48}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-[48px] w-[64px] shrink-0 border object-cover"
                    style={{ borderColor: 'var(--sd-rule-soft)' }}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
              </div>
              <p
                className="mt-2 border-l-2 border-[#FF4D1C] pl-2 text-[11.5px] font-medium leading-[1.35]"
                style={{ color: 'var(--sd-ink)' }}
              >
                {current.whyItMatters}
              </p>
              {current.bullets?.[0] && (
                <p
                  className="mt-1.5 line-clamp-2 text-[11px] leading-[1.38]"
                  style={{ color: 'var(--sd-ink-secondary)' }}
                >
                  • {current.bullets[0]}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Controls Footer */}
        <div
          className="flex items-center justify-between border-t px-3 py-1.5 font-mono text-[9px]"
          style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}
        >
          <span className="tabular-nums" style={{ color: 'var(--sd-ink-muted)' }}>
            {articles.length ? `${(idx % articles.length) + 1} / ${articles.length}` : '0 / 0'}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIdx((i) => (i - 1 + articles.length) % Math.max(1, articles.length))}
              className="p-1 opacity-70 transition hover:opacity-100"
              title="Previous brief"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setPaused((p) => !p)}
              className="p-1 opacity-70 transition hover:text-[#FF4D1C] hover:opacity-100"
              title={paused ? 'Resume auto-cycle' : 'Pause auto-cycle'}
            >
              {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            </button>
            <button
              onClick={() => setIdx((i) => (i + 1) % Math.max(1, articles.length))}
              className="p-1 opacity-70 transition hover:opacity-100"
              title="Next brief"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
