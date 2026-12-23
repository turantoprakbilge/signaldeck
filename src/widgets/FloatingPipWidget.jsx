import React from 'react';
import { ExternalLink, Pin, X } from 'lucide-react';
import { PlatformMark } from '../components/ServiceBadges';

export default function FloatingPipWidget() {
  const params = new URLSearchParams(window.location.search);
  const videoId = params.get('v');
  const listId = params.get('list');
  const title = params.get('title') || 'SignalDeck Theater';
  const kind = params.get('kind') === 'ytmusic' ? 'ytmusic' : 'youtube';
  const accent = kind === 'ytmusic' ? '#FF0033' : '#FF4D1C';

  let embedSrc = '';
  let extUrl = 'https://www.youtube.com/';
  if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    const qs = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1' });
    if (listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId)) qs.set('list', listId);
    embedSrc = `https://www.youtube-nocookie.com/embed/${videoId}?${qs.toString()}`;
    extUrl =
      kind === 'ytmusic'
        ? `https://music.youtube.com/watch?v=${videoId}`
        : `https://www.youtube.com/watch?v=${videoId}`;
  } else if (listId && /^[A-Za-z0-9_-]{10,64}$/.test(listId)) {
    embedSrc = `https://www.youtube-nocookie.com/embed/videoseries?list=${listId}&autoplay=1&rel=0`;
    extUrl =
      kind === 'ytmusic'
        ? `https://music.youtube.com/playlist?list=${listId}`
        : `https://www.youtube.com/playlist?list=${listId}`;
  }

  return (
    <div className="h-screen w-screen bg-transparent p-1">
      <div className="floating-hw flex h-full w-full flex-col overflow-hidden">
        <div className="h-[2.5px] w-full shrink-0" style={{ backgroundColor: accent }} />
        <div className="drag-region flex items-center justify-between border-b border-[#2A2825] bg-[#141413] px-2.5 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span style={{ color: accent }}>
              <PlatformMark platform={kind} className="h-3.5 w-3.5 shrink-0" />
            </span>
            <span className="truncate font-mono text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#F4F1EA]">
              {title}
            </span>
          </div>
          <div className="no-drag flex items-center gap-0.5 pl-2">
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('toggle-pin')}
              className="p-1 text-[#8E897E] transition hover:text-[#F4F1EA]"
              title="Toggle always on top"
              aria-label="Toggle always on top"
            >
              <Pin className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.openExternal?.(extUrl)}
              className="p-1 text-[#8E897E] transition hover:text-[#F4F1EA]"
              title="Open in browser"
              aria-label="Open in browser"
            >
              <ExternalLink className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('close-widget')}
              className="p-1 text-[#8E897E] transition hover:text-[#FF4D1C]"
              title="Close mini theater"
              aria-label="Close mini theater"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
        <div className="relative flex-1 bg-black">
          {embedSrc ? (
            <iframe
              src={embedSrc}
              title={title}
              width="460"
              height="260"
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="flex h-full items-center justify-center font-mono text-[10px] text-[#8E897E]">
              Invalid video reference
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
