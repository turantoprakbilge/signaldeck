import React, { useMemo, useState } from 'react';
import { Disc3, Plus, Search, Trash2, X } from 'lucide-react';
import MediaThumb from './MediaThumb';

const YTM_FILTERS = [
  { id: 'songs', label: 'SONGS' },
  { id: 'videos', label: 'VIDEOS' },
  { id: 'albums', label: 'ALBUMS' },
  { id: 'playlists', label: 'PLAYLISTS' }
];

const YtmDiscoverPanel = React.memo(function YtmDiscoverPanel({
  savedYtMusic,
  builtinStations,
  onUpdateConfig,
  onPlayYtm,
  onFlash
}) {
  const [ytmQuery, setYtmQuery] = useState('');
  const [ytmFilter, setYtmFilter] = useState('songs');
  const [ytmResults, setYtmResults] = useState([]);
  const [ytmBusy, setYtmBusy] = useState(false);
  const [ytmErr, setYtmErr] = useState('');

  const ytmLibrary = useMemo(() => {
    const builtins = builtinStations || [];
    const saved = Array.isArray(savedYtMusic) ? savedYtMusic : [];
    return [...saved, ...builtins];
  }, [builtinStations, savedYtMusic]);

  const handleSearchYtm = async (e, overrideFilter) => {
    if (e) e.preventDefault();
    const q = ytmQuery.trim();
    const f = overrideFilter || ytmFilter;
    if (!q) return;
    if (/youtube\.com|youtu\.be/i.test(q)) {
      const mUrl = q.replace('www.youtube.com', 'music.youtube.com');
      onPlayYtm(mUrl, 'URL');
      setYtmQuery('');
      return;
    }
    setYtmBusy(true);
    setYtmErr('');
    try {
      const res = await window.signalDeck?.searchYouTubeMusic?.(q, f);
      if (res?.ok) setYtmResults(res.items || []);
      else setYtmErr(res?.error || 'Search failed');
    } finally {
      setYtmBusy(false);
    }
  };

  const handleSaveYtmItem = (item) => {
    const prev = Array.isArray(savedYtMusic) ? savedYtMusic : [];
    const key = item.videoId || item.listId;
    if (!key || prev.some((x) => (x.videoId || x.listId) === key)) return;
    onUpdateConfig?.({ media: { savedYtMusic: [{ ...item, builtin: false }, ...prev].slice(0, 30) } });
    onFlash?.(`Saved ${item.title}`);
  };

  const handleRemoveYtmItem = (item) => {
    const key = item.videoId || item.listId;
    const prev = Array.isArray(savedYtMusic) ? savedYtMusic : [];
    onUpdateConfig?.({ media: { savedYtMusic: prev.filter((x) => (x.videoId || x.listId) !== key) } });
  };

  const list = ytmResults.length > 0 ? ytmResults : ytmLibrary;

  return (
    <div className="sd-panel-fade hw-scroll sd-main-scroll absolute inset-0 flex flex-col gap-2.5 overflow-y-auto bg-[#111110] p-3">
      <form onSubmit={handleSearchYtm} className="hw-well shrink-0 space-y-2 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#FF4D6D]">
            Fast Discover → Plays In YT Music
          </span>
          <div className="flex gap-1">
            {YTM_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setYtmFilter(f.id);
                  if (ytmQuery.trim()) handleSearchYtm(null, f.id);
                }}
                className={`px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${
                  ytmFilter === f.id ? 'bg-[#C80028] text-[#FAF7F0]' : 'text-[#9E988C] hover:text-[#F4F1EA]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={ytmQuery}
            onChange={(e) => setYtmQuery(e.target.value)}
            placeholder="Search tracks or paste URL…"
            className="min-w-0 flex-1 border border-[#35322E] bg-[#0B0B0A] px-2.5 py-2 font-mono text-[11px] text-[#F4F1EA] placeholder-[#8E897E] outline-none focus:border-[#FF0033]"
          />
          <button type="submit" disabled={ytmBusy} className="hw-key flex items-center gap-1 px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase text-[#FF4D6D]">
            <Search className="h-3 w-3" aria-hidden="true" />
            {ytmBusy ? '…' : 'GO'}
          </button>
          {ytmResults.length > 0 && (
            <button type="button" onClick={() => setYtmResults([])} className="hw-key p-1.5"><X className="h-3 w-3" /></button>
          )}
        </div>
        {ytmErr && <div className="font-mono text-[9px] text-[#FF4D1C]">{ytmErr}</div>}
      </form>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#8E897E]">
          <span>{ytmResults.length > 0 ? 'Search Results' : 'Focus Radio & Saved Crate'}</span>
          <span>{list.length}</span>
        </div>
        {list.map((item, idx) => {
          const key = item.videoId || item.listId || item.id;
          const playUrl = item.url || (item.listId ? `https://music.youtube.com/playlist?list=${item.listId}` : `https://music.youtube.com/watch?v=${item.videoId}`);
          return (
            <div
              key={key}
              className={`${idx >= 8 ? 'cv-media-row ' : ''}flex items-center justify-between gap-2 border border-[#2B2926] bg-[#151513] px-2 py-1.5 transition-colors hover:border-[#FF0033]`}
            >
              <button
                type="button"
                onClick={() => onPlayYtm(playUrl, item.title)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <MediaThumb
                  src={item.thumbnail || (item.videoId ? `https://i.ytimg.com/vi/${item.videoId}/default.jpg` : '')}
                  width={40}
                  height={40}
                  loading={idx >= 8 ? 'lazy' : 'eager'}
                  className="h-10 w-10 shrink-0 object-cover"
                  fallbackClassName="flex h-10 w-10 shrink-0 items-center justify-center bg-[#FF0033]/15 text-[#FF4D6D]"
                  fallback={<Disc3 className="h-4 w-4" />}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] font-semibold text-[#F4F1EA]">{item.title}</div>
                  <div className="truncate font-mono text-[9px] text-[#9E988C]">{item.artist}{item.duration ? ` · ${item.duration}` : ''}</div>
                </div>
              </button>
              {ytmResults.length > 0 ? (
                <button type="button" onClick={() => handleSaveYtmItem(item)} className="p-1 text-[#9E988C] hover:text-[#34D399]" title="Save to Crate">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : !item.builtin ? (
                <button type="button" onClick={() => handleRemoveYtmItem(item)} className="p-1 text-[#9E988C] hover:text-[#FF7A4D]" title="Remove">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default YtmDiscoverPanel;
