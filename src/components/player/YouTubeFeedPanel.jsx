import React, { useMemo, useState } from 'react';
import { ExternalLink, ListMusic, Play, X } from 'lucide-react';
import MediaThumb from './MediaThumb';

const YouTubeFeedCard = React.memo(function YouTubeFeedCard({ video, deferred, onPlay }) {
  return (
    <button
      type="button"
      onClick={() => onPlay(video.url, video.title)}
      className={`${deferred ? 'cv-video-card ' : ''}group flex w-full gap-2.5 border border-[#2B2926] bg-[#151513] p-2 text-left transition-colors hover:border-[#FF4D1C]`}
    >
      <div className="relative h-[58px] w-[102px] shrink-0 overflow-hidden bg-black">
        <MediaThumb
          src={video.thumbnail || (video.videoId ? `https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg` : '')}
          width={102}
          height={58}
          loading={deferred ? 'lazy' : 'eager'}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          fallbackClassName="flex h-full w-full items-center justify-center bg-[#1A1917] text-[#FF4D1C]"
          fallback={<Play className="h-5 w-5" />}
        />
        {video.duration && (
          <span className="absolute bottom-1 right-1 bg-black/85 px-1 font-mono text-[8px] font-bold text-[#F4F1EA]">
            {video.duration}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="line-clamp-2 text-[11px] font-semibold leading-[1.28] text-[#F4F1EA] group-hover:text-[#FF4D1C]">
          {video.title}
        </div>
        <div className="truncate font-mono text-[9px] text-[#9E988C]">
          {video.channel}
          {video.publishedText ? ` · ${video.publishedText}` : ''}
        </div>
      </div>
    </button>
  );
});

const YouTubeFeedPanel = React.memo(function YouTubeFeedPanel({
  videos,
  customChannelsCount,
  showLoginNotice,
  onDismissLoginNotice,
  onOpenGoogleSignIn,
  onPlayVideo
}) {
  const [ytFeedQuery, setYtFeedQuery] = useState('');
  const [ytFeedCat, setYtFeedCat] = useState('ALL');
  const [ytFeedResults, setYtFeedResults] = useState(null);
  const [ytFeedBusy, setYtFeedBusy] = useState(false);
  const [ytFeedErr, setYtFeedErr] = useState('');

  const ytFeedVideos = useMemo(() => {
    if (Array.isArray(ytFeedResults)) return ytFeedResults;
    let list = videos || [];
    if (ytFeedCat !== 'ALL') list = list.filter((v) => v.category === ytFeedCat);
    return list;
  }, [ytFeedResults, videos, ytFeedCat]);

  const handleSearchYtDock = async (e) => {
    if (e) e.preventDefault();
    const q = ytFeedQuery.trim();
    if (!q) {
      setYtFeedResults(null);
      return;
    }
    if (/youtube\.com|youtu\.be/i.test(q)) {
      onPlayVideo(q, 'YouTube URL');
      setYtFeedQuery('');
      return;
    }
    setYtFeedBusy(true);
    setYtFeedErr('');
    try {
      const res = await window.signalDeck?.searchYouTube?.(q);
      if (res?.ok) setYtFeedResults(res.items || []);
      else setYtFeedErr(res?.error || 'YouTube search failed');
    } finally {
      setYtFeedBusy(false);
    }
  };

  return (
    <div className="sd-panel-fade hw-scroll sd-main-scroll absolute inset-0 flex flex-col gap-2.5 overflow-y-auto bg-[#111110] p-3">
      {showLoginNotice && (
        <div className="flex flex-col gap-2 border border-[#4A251B] bg-[#1C1311] p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="font-mono text-[8.5px] leading-snug text-[#F4D9D0]">
              Your <strong>{customChannelsCount} subscribed channels</strong> &amp; live search work right here with zero login. Google blocks embedded Electron login for comments/history/private playlists.
            </div>
            <button
              type="button"
              onClick={onDismissLoginNotice}
              className="shrink-0 text-[#9E8A84] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => window.signalDeck?.launchMediaApp?.('youtube', 'https://www.youtube.com/feed/subscriptions', 'app')}
              className="flex items-center gap-1 border border-[#BF320B] bg-[#BF320B] px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#FAF7F0] hover:brightness-110"
            >
              <ExternalLink className="h-2.5 w-2.5" />
              Open Signed-In YT in Brave
            </button>
            <button
              type="button"
              onClick={() => {
                onDismissLoginNotice();
                onOpenGoogleSignIn();
              }}
              className="hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#10B981]"
            >
              <ListMusic className="h-2.5 w-2.5" />
              OAuth Sync
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSearchYtDock} className="hw-well shrink-0 space-y-2 p-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#FF4D1C]">
            YouTube Search &amp; Feed
          </span>
          <div className="flex gap-1">
            {['ALL', 'MY SUBS', 'AI / TECH', 'MUSIC'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setYtFeedResults(null);
                  setYtFeedCat(cat);
                }}
                className={`px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${
                  !ytFeedResults && ytFeedCat === cat ? 'bg-[#BF320B] text-[#FAF7F0]' : 'text-[#9E988C] hover:text-[#F4F1EA]'
                }`}
              >
                {cat === 'MY SUBS' ? 'SUBS' : cat === 'AI / TECH' ? 'AI' : cat === 'MUSIC' ? 'MUS' : 'ALL'}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={ytFeedQuery}
            onChange={(e) => setYtFeedQuery(e.target.value)}
            placeholder="Search YouTube or paste any watch URL…"
            className="min-w-0 flex-1 border border-[#35322E] bg-[#0B0B0A] px-2.5 py-2 font-mono text-[11px] text-[#F4F1EA] placeholder-[#8E897E] outline-none focus:border-[#FF4D1C]"
          />
          <button
            type="submit"
            disabled={ytFeedBusy}
            className="border border-[#BF320B] bg-[#BF320B] px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase text-[#FAF7F0] hover:brightness-110"
          >
            {ytFeedBusy ? '…' : 'GO'}
          </button>
          {ytFeedResults && (
            <button
              type="button"
              onClick={() => {
                setYtFeedResults(null);
                setYtFeedQuery('');
              }}
              className="hw-key p-1.5"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        {ytFeedErr && <div className="font-mono text-[9px] text-[#FF4D1C]">{ytFeedErr}</div>}
      </form>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#8E897E]">
          <span>{ytFeedResults ? 'Search Results' : ytFeedCat === 'MY SUBS' ? 'Your Subscriptions' : 'Latest Videos'}</span>
          <span>{ytFeedVideos.length}</span>
        </div>
        {ytFeedVideos.length === 0 ? (
          <div className="border border-dashed border-[#2F2D29] bg-[#141412] p-3 text-center font-mono text-[9.5px] text-[#8E897E]">
            No videos yet — click Refresh or search above.
          </div>
        ) : (
          ytFeedVideos.map((v, idx) => (
            <YouTubeFeedCard
              key={v.videoId || v.id}
              video={v}
              deferred={idx >= 6}
              onPlay={onPlayVideo}
            />
          ))
        )}
      </div>
    </div>
  );
});

export default YouTubeFeedPanel;
