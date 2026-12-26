import React, { useMemo, useState } from 'react';
import { Play, Search, RefreshCw, Plus, X, MessageSquare } from 'lucide-react';
import { formatRelativeTime } from '../lib/format';
import MediaThumb from './player/MediaThumb';
import SignalSelect from './SignalSelect';
import CollapsePanel from './CollapsePanel';

const CHANNEL_CATEGORY_OPTIONS = [
  { value: 'MY SUBS', label: 'MY SUBS' },
  { value: 'AI / TECH', label: 'AI / TECH' },
  { value: 'MUSIC', label: 'MUSIC' }
];

function formatViews(n) {
  if (!n || Number.isNaN(Number(n))) return '';
  const v = Number(n);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}K`;
  return String(v);
}

const YouTubeRadarPanel = React.memo(function YouTubeRadarPanel({
  config,
  presets,
  feeds,
  onUpdateConfig,
  onRefreshFeeds,
  onPlayVideoInDock,
  onAskAboutMedia
}) {
  const mediaCfg = config?.media || {};
  const [ytQuery, setYtQuery] = useState('');
  const [ytSearchResults, setYtSearchResults] = useState(null);
  const [ytBusy, setYtBusy] = useState(false);
  const [ytErr, setYtErr] = useState('');
  const [ytCategory, setYtCategory] = useState('ALL');
  const [ytChannelFilter, setYtChannelFilter] = useState('ALL');
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [channelInput, setChannelInput] = useState('');
  const [channelCat, setChannelCat] = useState('AI / TECH');
  const [feedsRefreshing, setFeedsRefreshing] = useState(false);

  const allYtChannels = useMemo(() => {
    const builtins = presets?.youtubeChannels || [];
    const custom = Array.isArray(mediaCfg.customYoutubeChannels) ? mediaCfg.customYoutubeChannels : [];
    const map = new Map();
    for (const c of [...builtins, ...custom]) {
      if (c?.id && !map.has(c.id)) map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [presets?.youtubeChannels, mediaCfg.customYoutubeChannels]);

  const displayedVideos = useMemo(() => {
    if (Array.isArray(ytSearchResults)) return ytSearchResults;
    let list = feeds?.videos || [];
    if (ytCategory !== 'ALL') list = list.filter((v) => v.category === ytCategory);
    if (ytChannelFilter !== 'ALL') list = list.filter((v) => v.channelId === ytChannelFilter);
    return list;
  }, [ytSearchResults, feeds?.videos, ytCategory, ytChannelFilter]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const q = ytQuery.trim();
    if (!q) {
      setYtSearchResults(null);
      return;
    }
    if (/youtube\.com|youtu\.be/i.test(q)) {
      onPlayVideoInDock?.(q);
      setYtQuery('');
      return;
    }
    setYtBusy(true);
    setYtErr('');
    try {
      const res = await window.signalDeck?.searchYouTube?.(q);
      if (res?.ok) setYtSearchResults(res.items || []);
      else setYtErr(res?.error || 'Search failed');
    } finally {
      setYtBusy(false);
    }
  };

  const handleAddChannel = async (e) => {
    e.preventDefault();
    if (!channelInput.trim()) return;
    setYtBusy(true);
    setYtErr('');
    try {
      const res = await window.signalDeck?.resolveYouTubeChannel?.(channelInput.trim(), channelCat);
      if (!res?.ok) {
        setYtErr(res?.error || 'Channel lookup failed');
        return;
      }
      const prev = Array.isArray(mediaCfg.customYoutubeChannels) ? mediaCfg.customYoutubeChannels : [];
      if (!allYtChannels.some((c) => c.id === res.channel.id)) {
        await onUpdateConfig?.({ media: { customYoutubeChannels: [...prev, res.channel] } });
      }
      setChannelInput('');
      setShowAddChannel(false);
      setFeedsRefreshing(true);
      await onRefreshFeeds?.();
      setFeedsRefreshing(false);
    } finally {
      setYtBusy(false);
    }
  };

  const handleRemoveChannel = async (cid) => {
    const prev = Array.isArray(mediaCfg.customYoutubeChannels) ? mediaCfg.customYoutubeChannels : [];
    await onUpdateConfig?.({ media: { customYoutubeChannels: prev.filter((c) => c.id !== cid) } });
    if (ytChannelFilter === cid) setYtChannelFilter('ALL');
  };

  const handleRefresh = async () => {
    if (feedsRefreshing) return;
    setFeedsRefreshing(true);
    try {
      await onRefreshFeeds?.();
    } finally {
      setFeedsRefreshing(false);
    }
  };

  return (
    <div className="hw-deck min-w-0 space-y-3 overflow-hidden p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B2926] pb-3">
        <div>
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#F4F1EA]">
            TV // YouTube Channel Radar
          </div>
          <div className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#9E988C]">
            Click any video to play inside the docked player
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'MY SUBS', 'AI / TECH', 'MUSIC'].map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={!ytSearchResults && ytCategory === cat}
              onClick={() => {
                setYtSearchResults(null);
                setYtCategory(cat);
                setYtChannelFilter('ALL');
              }}
              className={`px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.08em] ${
                !ytSearchResults && ytCategory === cat ? 'hw-key-active' : 'hw-key'
              }`}
            >
              {cat}
            </button>
          ))}
          <button type="button" aria-expanded={showAddChannel} onClick={() => setShowAddChannel((v) => !v)} className="hw-key flex items-center gap-1 px-2.5 py-1 font-mono text-[9px] font-bold uppercase text-[#10B981]">
            <Plus className="h-3 w-3" />
            Channel
          </button>
          <button type="button" onClick={handleRefresh} disabled={feedsRefreshing} className="hw-key flex items-center gap-1 px-2.5 py-1 font-mono text-[9px] font-bold uppercase">
            <RefreshCw className={`h-3 w-3 ${feedsRefreshing ? 'animate-spin' : ''}`} />
            RSS
          </button>
        </div>
      </div>

      <form onSubmit={handleSearch} className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={ytQuery}
            onChange={(e) => setYtQuery(e.target.value)}
            placeholder="Search YouTube or paste any watch / playlist URL…"
            className="w-full border border-[#35322E] bg-[#0B0B0A] py-2 pl-3 pr-8 font-mono text-[11px] text-[#F4F1EA] placeholder-[#8E897E] outline-none focus:border-[#FF4D1C]"
          />
          {ytSearchResults && (
            <button type="button" aria-label="Clear search results" onClick={() => { setYtSearchResults(null); setYtQuery(''); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8E897E] transition-colors hover:text-[#F4F1EA]">
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <button type="submit" disabled={ytBusy} className="hw-key-active flex shrink-0 items-center gap-1.5 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em] sm:px-4">
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          {ytBusy ? '…' : 'SEARCH'}
        </button>
      </form>

      <CollapsePanel open={showAddChannel} exitDurationMs={230}>
        <form onSubmit={handleAddChannel} className="hw-well flex flex-wrap items-center gap-2 p-2.5">
          <input
            type="text"
            aria-label="YouTube channel handle or URL"
            value={channelInput}
            onChange={(e) => setChannelInput(e.target.value)}
            placeholder="@mkbhd or https://www.youtube.com/@channel"
            className="min-w-0 flex-1 border border-[#35322E] bg-[#0B0B0A] px-2.5 py-1.5 font-mono text-[10.5px] text-[#F4F1EA] outline-none focus:border-[#10B981] sm:min-w-[220px]"
          />
          <SignalSelect
            id="sd-radar-channel-cat"
            name="channelCategory"
            value={channelCat}
            options={CHANNEL_CATEGORY_OPTIONS}
            onChange={setChannelCat}
            tone="dark"
            size="sm"
            ariaLabel="Channel category"
            className="w-[126px] shrink-0"
          />
          <button type="submit" disabled={ytBusy} className="hw-key-active px-3 py-1.5 font-mono text-[9.5px] font-bold uppercase">
            {ytBusy ? 'ADDING…' : 'SUBSCRIBE'}
          </button>
        </form>
      </CollapsePanel>

      {ytErr && <div role="alert" className="sd-panel-fade font-mono text-[9.5px] text-[#FF4D1C]">{ytErr}</div>}

      {!ytSearchResults && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-pressed={ytChannelFilter === 'ALL'}
            onClick={() => setYtChannelFilter('ALL')}
            className={`sd-press-chip border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.06em] ${
              ytChannelFilter === 'ALL' ? 'border-[#FF4D1C] bg-[#FF4D1C]/20 text-[#F4F1EA]' : 'border-[#2D2B27] text-[#8E897E]'
            }`}
          >
            All ({allYtChannels.length})
          </button>
          {allYtChannels.map((c) => {
            const active = ytChannelFilter === c.id;
            return (
              <span key={c.id} className={`inline-flex items-center border transition-colors ${active ? 'border-[#FF4D1C] bg-[#FF4D1C]/20 text-[#F4F1EA]' : 'border-[#2D2B27] text-[#9E988C]'}`}>
                <button type="button" aria-pressed={active} onClick={() => setYtChannelFilter(active ? 'ALL' : c.id)} className="px-2 py-0.5 font-mono text-[8.5px]">
                  {c.name}
                </button>
                {!c.builtin && (
                  <button type="button" aria-label={`Remove channel ${c.name}`} onClick={() => handleRemoveChannel(c.id)} className="border-l border-[#2D2B27] px-1 py-0.5 transition-colors hover:text-[#FF4D1C]">
                    <X className="h-2.5 w-2.5" aria-hidden="true" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      <div
        key={`${ytSearchResults ? 'search' : ytCategory}-${ytChannelFilter}`}
        className="sd-panel-fade grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
      >
        {displayedVideos.length === 0 ? (
          <div className="col-span-full flex flex-col items-center gap-2 border border-dashed border-[#3A3731] bg-[#141412] py-12 text-center">
            <div className="font-mono text-[11px] font-semibold text-[#D4CFC5]">
              {ytSearchResults ? 'No videos matched that search.' : 'No videos loaded yet.'}
            </div>
            <div className="font-mono text-[9.5px] text-[#9E988C]">
              Tap RSS to pull fresh uploads or subscribe to a channel above.
            </div>
            <button type="button" onClick={handleRefresh} disabled={feedsRefreshing} className="hw-key mt-1 flex items-center gap-1.5 px-3 py-1.5 font-mono text-[9.5px] font-bold uppercase text-[#F4F1EA]">
              <RefreshCw className={`h-3 w-3 ${feedsRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh Feeds
            </button>
          </div>
        ) : displayedVideos.map((v, idx) => (
          <div key={v.videoId || v.id} className={`${idx >= 8 ? 'cv-radar-card ' : ''}group flex flex-col overflow-hidden border border-[#2B2926] bg-[#141413] transition-colors hover:border-[#FF4D1C]`}>
            <button type="button" onClick={() => onPlayVideoInDock?.(v.url)} className="relative aspect-video w-full overflow-hidden bg-black text-left">
              <MediaThumb
                src={v.thumbnail || (v.videoId ? `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg` : '')}
                width={320}
                height={180}
                loading={idx >= 8 ? 'lazy' : 'eager'}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                fallbackClassName="flex h-full w-full items-center justify-center bg-[#1A1917] text-[#FF4D1C]"
                fallback={<Play className="h-8 w-8" />}
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
                <span className="flex h-10 w-10 scale-90 items-center justify-center rounded-full bg-[#FF4D1C] text-[#FAF7F0] opacity-0 shadow-lg transition-[transform,opacity] group-hover:scale-100 group-hover:opacity-100">
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </span>
              </span>
              {v.duration && (
                <span className={`absolute bottom-1.5 right-1.5 px-1.5 py-[1px] font-mono text-[8.5px] font-bold ${v.isLive || v.duration === 'LIVE' ? 'bg-[#FF0033] text-white' : 'bg-black/80 text-[#F4F1EA]'}`}>
                  {v.duration}
                </span>
              )}
            </button>
            <div className="flex flex-1 flex-col justify-between p-2.5">
              <button type="button" onClick={() => onPlayVideoInDock?.(v.url)} className="line-clamp-2 text-left text-[12px] font-semibold leading-[1.3] text-[#F4F1EA] hover:text-[#FF4D1C]">
                {v.title}
              </button>
              <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[9px] text-[#8E897E]">
                <span className="truncate">{v.channel}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <span>{v.views ? `${formatViews(v.views)} · ` : ''}{v.publishedAt ? formatRelativeTime(v.publishedAt) : (v.publishedText || '').replace(' ago', '')}</span>
                  <button
                    type="button"
                    aria-label={`Ask AGY about ${v.title}`}
                    onClick={() => onAskAboutMedia?.(`Discuss the YouTube video "${v.title}" by ${v.channel} in context of the AI benchmarks & news on my screen.`)}
                    className="text-[#10B981] transition-opacity hover:opacity-100"
                    title="Ask AGY about this video"
                  >
                    <MessageSquare className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

export default YouTubeRadarPanel;
