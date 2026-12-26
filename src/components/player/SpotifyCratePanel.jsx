import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Link2, Plus, Trash2 } from 'lucide-react';
import { SpotifyMark } from '../ServiceBadges';
import MediaThumb from './MediaThumb';

const SpotifyPresetRow = React.memo(function SpotifyPresetRow({ item, active, onSelect, onRemove }) {
  return (
    <div
      className={`cv-media-row flex items-center justify-between gap-2 border px-2.5 py-2 transition-colors ${
        active ? 'border-[#1DB954] bg-[#1DB954]/12' : 'border-[#2B2926] bg-[#151513] hover:border-[#4A463F]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(item.embedUrl)}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <MediaThumb
          src={item.thumbnail}
          width={32}
          height={32}
          loading="lazy"
          className="h-8 w-8 shrink-0 object-cover"
          fallbackClassName="flex h-8 w-8 shrink-0 items-center justify-center bg-[#1DB954]/15 text-[#1DB954]"
          fallback={<SpotifyMark className="h-4 w-4" />}
        />
        <div className="min-w-0">
          <div className="truncate text-[11.5px] font-semibold text-[#F4F1EA]">{item.title}</div>
          <div className="truncate font-mono text-[9px] uppercase text-[#9E988C]">{item.subtitle || item.type}</div>
        </div>
      </button>
      <div className="flex shrink-0 items-center gap-0.5">
        {item.url && (
          <button
            type="button"
            onClick={() => window.signalDeck?.launchMediaApp?.('spotify', item.url, 'app')}
            className="p-1 text-[#9E988C] hover:text-[#1DB954]"
            title="Open full playlist in Spotify"
            aria-label={`Open ${item.title} in Spotify`}
          >
            <ExternalLink className="h-3 w-3" />
          </button>
        )}
        {!item.builtin && (
          <button
            type="button"
            onClick={() => onRemove(item)}
            className="p-1 text-[#9E988C] hover:text-[#FF7A4D]"
            title="Remove"
            aria-label={`Remove ${item.title}`}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
});

const SpotifyCratePanel = React.memo(function SpotifyCratePanel({
  lastSpotifyEmbed,
  savedSpotify,
  builtinPresets,
  onUpdateConfig,
  onFlash
}) {
  const defaultEmbed =
    lastSpotifyEmbed ||
    builtinPresets?.[0]?.embedUrl ||
    'https://open.spotify.com/embed/playlist/37i9dQZF1DX5trt9i14X7j?utm_source=generator&theme=0';

  const [spotifyEmbed, setSpotifyEmbed] = useState(defaultEmbed);
  const [spotifyInput, setSpotifyInput] = useState('');
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [spotifyErr, setSpotifyErr] = useState('');

  useEffect(() => {
    if (lastSpotifyEmbed && lastSpotifyEmbed !== spotifyEmbed) {
      setSpotifyEmbed(lastSpotifyEmbed);
    }
  }, [lastSpotifyEmbed]);

  const spotifyPresets = useMemo(() => {
    const saved = Array.isArray(savedSpotify) ? savedSpotify : [];
    const builtins = builtinPresets || [];
    return [...saved, ...builtins];
  }, [builtinPresets, savedSpotify]);

  const handleSelectPreset = React.useCallback(
    (embedUrl) => {
      setSpotifyEmbed(embedUrl);
      onUpdateConfig?.({ media: { lastSpotifyEmbed: embedUrl } });
    },
    [onUpdateConfig]
  );

  const handleRemoveSpotify = React.useCallback(
    (item) => {
      const prev = Array.isArray(savedSpotify) ? savedSpotify : [];
      onUpdateConfig?.({
        media: { savedSpotify: prev.filter((x) => !(x.id === item.id && x.type === item.type)) }
      });
    },
    [onUpdateConfig, savedSpotify]
  );

  const handleResolveSpotify = async (saveAfter = false) => {
    const raw = spotifyInput.trim();
    if (!raw) return;
    setSpotifyBusy(true);
    setSpotifyErr('');
    try {
      const res = await window.signalDeck?.resolveSpotify?.(raw);
      if (!res?.ok) {
        setSpotifyErr(res?.error || 'Invalid Spotify URL/URI.');
        return;
      }
      setSpotifyEmbed(res.item.embedUrl);
      const patch = { lastSpotifyEmbed: res.item.embedUrl };
      if (saveAfter) {
        const prev = Array.isArray(savedSpotify) ? savedSpotify : [];
        if (!prev.some((x) => x.id === res.item.id && x.type === res.item.type)) {
          patch.savedSpotify = [res.item, ...prev].slice(0, 24);
        }
        onFlash?.(`Saved ${res.item.title}`);
      }
      onUpdateConfig?.({ media: patch });
      setSpotifyInput('');
    } finally {
      setSpotifyBusy(false);
    }
  };

  return (
    <div className="sd-panel-fade hw-scroll sd-main-scroll absolute inset-0 flex flex-col gap-2.5 overflow-y-auto bg-[#111110] p-3">
      <div className="hw-well sd-contain-widget shrink-0 overflow-hidden p-1.5">
        <iframe
          key={spotifyEmbed}
          src={spotifyEmbed}
          title="Spotify Player"
          width="100%"
          height="352"
          className="block h-[352px] w-full rounded-[6px] border-0 bg-[#121212]"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        />
        <div className="mt-1.5 flex items-center justify-between gap-2 px-1 font-mono text-[8.5px] text-[#8E897E]">
          <span>30s previews run here · Full tracks open in Spotify</span>
          <button
            type="button"
            onClick={() => window.signalDeck?.openExternal?.(spotifyEmbed.replace('/embed/', '/').split('?')[0])}
            className="shrink-0 text-[#1DB954] hover:underline"
          >
            Open full ↗
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleResolveSpotify(false);
        }}
        className="hw-well shrink-0 space-y-2 p-2.5"
      >
        <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#1DB954]">
          <Link2 className="h-3 w-3" />
          Load Any Spotify Playlist / Album / Track
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={spotifyInput}
            onChange={(e) => setSpotifyInput(e.target.value)}
            placeholder="open.spotify.com/playlist/… or spotify:…"
            className="min-w-0 flex-1 border border-[#35322E] bg-[#0B0B0A] px-2.5 py-2 font-mono text-[11px] text-[#F4F1EA] placeholder-[#8E897E] outline-none focus:border-[#1DB954]"
          />
          <button
            type="submit"
            disabled={spotifyBusy}
            className="hw-key px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase text-[#34D399]"
          >
            {spotifyBusy ? '…' : 'PLAY'}
          </button>
          <button
            type="button"
            disabled={spotifyBusy}
            onClick={() => handleResolveSpotify(true)}
            className="hw-key px-2 py-1.5"
            title="Save to Crate"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
        {spotifyErr && <div className="font-mono text-[9px] text-[#FF4D1C]">{spotifyErr}</div>}
      </form>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#8E897E]">
          <span>Spotify Focus Crate</span>
          <span>{spotifyPresets.length}</span>
        </div>
        {spotifyPresets.map((p) => (
          <SpotifyPresetRow
            key={`${p.type}-${p.id}`}
            item={p}
            active={spotifyEmbed === p.embedUrl}
            onSelect={handleSelectPreset}
            onRemove={handleRemoveSpotify}
          />
        ))}
      </div>
    </div>
  );
});

export default SpotifyCratePanel;
