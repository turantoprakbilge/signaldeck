import React, { useEffect, useState } from 'react';
import { ChevronDown, ExternalLink, ListMusic, LogIn, LogOut, Play, RefreshCw, Trash2 } from 'lucide-react';

const YtmLibraryPanel = React.memo(function YtmLibraryPanel({
  allLibraryPlaylists,
  savedYtmPlaylists,
  googleAuth,
  onSetGoogleAuth,
  oauthFormSignal,
  onUpdateConfig,
  onPlayYtm,
  onFlash
}) {
  const [oauthClientId, setOauthClientId] = useState('');
  const [oauthClientSecret, setOauthClientSecret] = useState('');
  const [oauthBusy, setOauthBusy] = useState(false);
  const [oauthErr, setOauthErr] = useState('');
  const [showOauthForm, setShowOauthForm] = useState(false);
  const [playlistInput, setPlaylistInput] = useState('');
  const [playlistBusy, setPlaylistBusy] = useState(false);
  const [playlistErr, setPlaylistErr] = useState('');
  const [expandedPlId, setExpandedPlId] = useState(null);
  const [plTracksMap, setPlTracksMap] = useState({});
  const [plLoadingId, setPlLoadingId] = useState(null);

  useEffect(() => {
    if (oauthFormSignal > 0) setShowOauthForm(true);
  }, [oauthFormSignal]);

  const handleImportPlaylist = async (e) => {
    if (e) e.preventDefault();
    const raw = playlistInput.trim();
    if (!raw) return;
    setPlaylistBusy(true);
    setPlaylistErr('');
    try {
      const res = await window.signalDeck?.fetchYouTubePlaylist?.(raw);
      if (!res?.ok || !res.playlist) {
        setPlaylistErr(res?.error || 'Could not load playlist.');
        return;
      }
      const pl = res.playlist;
      const prev = Array.isArray(savedYtmPlaylists) ? savedYtmPlaylists : [];
      const next = [pl, ...prev.filter((x) => x.listId !== pl.listId)].slice(0, 40);
      onUpdateConfig?.({ media: { savedYtmPlaylists: next } });
      setPlTracksMap((m) => ({ ...m, [pl.listId]: pl.tracks || [] }));
      setExpandedPlId(pl.listId);
      setPlaylistInput('');
      onFlash?.(`Imported "${pl.title}" (${pl.tracks?.length || 0} tracks)`);
    } finally {
      setPlaylistBusy(false);
    }
  };

  const handleRemoveImportedPlaylist = (listId) => {
    const prev = Array.isArray(savedYtmPlaylists) ? savedYtmPlaylists : [];
    onUpdateConfig?.({ media: { savedYtmPlaylists: prev.filter((x) => x.listId !== listId) } });
    if (expandedPlId === listId) setExpandedPlId(null);
  };

  const handleTogglePlaylistTracks = async (pl) => {
    if (expandedPlId === pl.listId) {
      setExpandedPlId(null);
      return;
    }
    setExpandedPlId(pl.listId);
    if (plTracksMap[pl.listId]?.length) return;
    if (Array.isArray(pl.tracks) && pl.tracks.length > 0) {
      setPlTracksMap((m) => ({ ...m, [pl.listId]: pl.tracks }));
      return;
    }
    setPlLoadingId(pl.listId);
    try {
      const res =
        pl.source === 'google-oauth'
          ? await window.signalDeck?.getGooglePlaylistItems?.(pl.listId)
          : await window.signalDeck?.fetchYouTubePlaylist?.(pl.listId);
      const tracks = res?.tracks || res?.playlist?.tracks || [];
      if (tracks.length > 0) {
        setPlTracksMap((m) => ({ ...m, [pl.listId]: tracks }));
      }
    } finally {
      setPlLoadingId(null);
    }
  };

  const handleConnectGoogleOAuth = async (e) => {
    if (e) e.preventDefault();
    setOauthBusy(true);
    setOauthErr('');
    try {
      onFlash?.('Opening your default browser for Google OAuth...');
      const res = await window.signalDeck?.connectGoogleOAuth?.({
        clientId: oauthClientId.trim(),
        clientSecret: oauthClientSecret.trim()
      });
      if (!res?.ok) {
        setOauthErr(res?.error || 'Google OAuth failed.');
        return;
      }
      if (res.status) onSetGoogleAuth?.(res.status);
      setShowOauthForm(false);
      setOauthClientSecret('');
      onFlash?.(`Synced ${res.playlists?.length || res.status?.playlists?.length || 0} playlists from Google!`);
    } finally {
      setOauthBusy(false);
    }
  };

  const handleSyncGoogle = async () => {
    setOauthBusy(true);
    setOauthErr('');
    try {
      const res = await window.signalDeck?.syncGoogleLibrary?.();
      if (!res?.ok) {
        setOauthErr(res?.error || 'Sync failed.');
        return;
      }
      if (res.status) onSetGoogleAuth?.(res.status);
      setPlTracksMap({});
      onFlash?.(`Synced ${res.playlists?.length || 0} playlists`);
    } finally {
      setOauthBusy(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    const res = await window.signalDeck?.disconnectGoogleOAuth?.();
    if (res?.status) onSetGoogleAuth?.(res.status);
    onFlash?.('Disconnected Google account');
  };

  return (
    <div className="hw-scroll sd-main-scroll absolute inset-0 flex flex-col gap-3 overflow-y-auto bg-[#111110] p-3">
      <form onSubmit={handleImportPlaylist} className="hw-well shrink-0 space-y-2 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#FF4D6D]">
            Import Any Playlist (Instant · No Login)
          </span>
          <span className="font-mono text-[8px] text-[#7D786E]">PUBLIC / UNLISTED</span>
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={playlistInput}
            onChange={(e) => setPlaylistInput(e.target.value)}
            placeholder="Paste YT Music / YouTube playlist URL or PL... ID"
            className="min-w-0 flex-1 border border-[#35322E] bg-[#0B0B0A] px-2.5 py-1.5 font-mono text-[10px] text-[#F4F1EA] placeholder-[#656056] outline-none focus:border-[#FF0033]"
          />
          <button
            type="submit"
            disabled={playlistBusy}
            className="border border-[#FF0033] bg-[#FF0033] px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase text-[#FAF7F0] hover:brightness-110 disabled:opacity-60"
          >
            {playlistBusy ? '...' : 'IMPORT'}
          </button>
        </div>
        {playlistErr && <div className="font-mono text-[9px] text-[#FF4D1C]">{playlistErr}</div>}
        <div className="font-mono text-[8.5px] leading-snug text-[#8E897E]">
          Tip: On YouTube Music, set a personal playlist to <strong>Unlisted</strong>, click Share → Copy link, and paste above. Full tracklist loads inside SignalDeck immediately.
        </div>
      </form>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#8E897E]">
          <span>Your Playlists ({allLibraryPlaylists.length})</span>
          {googleAuth.connected && (
            <button
              type="button"
              onClick={handleSyncGoogle}
              disabled={oauthBusy}
              className="flex items-center gap-1 text-[#10B981] hover:brightness-125"
            >
              <RefreshCw className={`h-2.5 w-2.5 ${oauthBusy ? 'animate-spin' : ''}`} />
              Sync
            </button>
          )}
        </div>

        {allLibraryPlaylists.length === 0 ? (
          <div className="border border-dashed border-[#2F2D29] bg-[#141412] p-3 text-center font-mono text-[9.5px] text-[#8E897E]">
            No playlists yet. Paste a playlist link above or connect Google below to sync your full private library.
          </div>
        ) : (
          allLibraryPlaylists.map((pl, pIdx) => {
            const isOpen = expandedPlId === pl.listId;
            const tracks = plTracksMap[pl.listId] || pl.tracks || [];
            const isBusy = plLoadingId === pl.listId;
            return (
              <div
                key={pl.listId}
                className={`${!isOpen && pIdx >= 8 ? 'cv-media-row ' : ''}border border-[#2B2926] bg-[#151513]`}
              >
                <div className="flex items-center gap-2 p-2">
                  <button
                    type="button"
                    onClick={() => handleTogglePlaylistTracks(pl)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {pl.thumbnail ? (
                      <img
                        src={pl.thumbnail}
                        alt=""
                        width={36}
                        height={36}
                        loading={pIdx >= 8 ? 'lazy' : 'eager'}
                        decoding="async"
                        className="h-9 w-9 shrink-0 object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#FF0033]/15 text-[#FF0033]">
                        <ListMusic className="h-4 w-4" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-semibold text-[#F4F1EA]">{pl.title}</div>
                      <div className="flex items-center gap-1.5 font-mono text-[8.5px] text-[#8E897E]">
                        <span>{pl.itemCount != null ? `${pl.itemCount} ${pl.itemCount === 1 ? 'track' : 'tracks'}` : 'Library'}</span>
                        <span>·</span>
                        <span className="uppercase">{pl.privacy || pl.source}</span>
                      </div>
                    </div>
                    <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-[#8E897E] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayYtm(pl.url, pl.title)}
                    className="hw-key flex h-7 w-7 shrink-0 items-center justify-center text-[#FF4D6D]"
                    title="Play playlist in YouTube Music"
                  >
                    <Play className="ml-0.5 h-3 w-3 fill-current" />
                  </button>
                  {pl.privacy === 'private' && (
                    <button
                      type="button"
                      onClick={() => window.signalDeck?.launchMediaApp?.('ytmusic', pl.url, 'app')}
                      className="hw-key flex h-7 w-7 shrink-0 items-center justify-center"
                      title="Open private playlist in Brave"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  )}
                  {pl.source === 'imported' && (
                    <button
                      type="button"
                      onClick={() => handleRemoveImportedPlaylist(pl.listId)}
                      className="p-1 text-[#7D786E] hover:text-[#FF4D1C]"
                      title="Remove"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
                {isOpen && (
                  <div className="hw-scroll max-h-[260px] divide-y divide-[#22211E] overflow-y-auto border-t border-[#262421] bg-[#0F0F0E]">
                    {isBusy ? (
                      <div className="p-3 text-center font-mono text-[9px] text-[#8E897E]">Loading tracks...</div>
                    ) : tracks.length === 0 ? (
                      <div className="p-3 text-center font-mono text-[9px] text-[#8E897E]">
                        Click Play to open directly in player (or open in Brave if private).
                      </div>
                    ) : (
                      tracks.map((t, idx) => (
                        <button
                          key={`${t.videoId}-${idx}`}
                          type="button"
                          onClick={() => onPlayYtm(t.url || `https://music.youtube.com/watch?v=${t.videoId}&list=${pl.listId}`, t.title)}
                          className={`${idx >= 8 ? 'cv-track-row ' : ''}flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-[#1B1A18]`}
                        >
                          <span className="w-4 shrink-0 font-mono text-[8.5px] text-[#6F6A60]">{idx + 1}</span>
                          <img
                            src={t.thumbnail}
                            alt=""
                            width={28}
                            height={28}
                            loading="lazy"
                            decoding="async"
                            className="h-7 w-7 shrink-0 object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[10.5px] font-medium text-[#F4F1EA]">{t.title}</div>
                            <div className="truncate font-mono text-[8px] text-[#8E897E]">{t.artist}{t.duration ? ` · ${t.duration}` : ''}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="hw-well shrink-0 space-y-2 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#10B981]">
            <LogIn className="h-3 w-3" />
            Official Google Sync (Real Browser)
          </div>
          {googleAuth.connected ? (
            <button
              type="button"
              onClick={handleDisconnectGoogle}
              className="flex items-center gap-1 font-mono text-[8px] uppercase text-[#8E897E] hover:text-[#FF4D1C]"
            >
              <LogOut className="h-2.5 w-2.5" />
              Disconnect
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowOauthForm((v) => !v)}
              className="hw-key px-2 py-0.5 font-mono text-[8px] font-bold uppercase"
            >
              {showOauthForm ? 'Hide' : 'Setup'}
            </button>
          )}
        </div>

        {googleAuth.connected ? (
          <div className="font-mono text-[9px] text-[#CFDACF]">
            Connected{googleAuth.channelTitle ? ` as ${googleAuth.channelTitle}` : ''} · {googleAuth.playlists?.length || 0} synced playlists (DPAPI-encrypted locally).
          </div>
        ) : (
          <div className="font-mono text-[8.5px] leading-relaxed text-[#9E988C]">
            Google blocks embedded Electron logins (&quot;This browser or app may not be secure&quot;). Use Google&apos;s official loopback OAuth flow in your default browser to sync private playlists &amp; Liked Music.
          </div>
        )}

        {(showOauthForm || (!googleAuth.connected && oauthErr)) && (
          <form onSubmit={handleConnectGoogleOAuth} className="space-y-1.5 pt-1">
            <input
              type="text"
              value={oauthClientId}
              onChange={(e) => setOauthClientId(e.target.value)}
              placeholder="Desktop OAuth Client ID (.apps.googleusercontent.com)"
              className="w-full border border-[#35322E] bg-[#0B0B0A] px-2 py-1.5 font-mono text-[9.5px] text-[#F4F1EA] placeholder-[#656056] outline-none focus:border-[#10B981]"
            />
            <input
              type="password"
              value={oauthClientSecret}
              onChange={(e) => setOauthClientSecret(e.target.value)}
              placeholder="Client Secret (from Google Cloud Desktop App JSON)"
              className="w-full border border-[#35322E] bg-[#0B0B0A] px-2 py-1.5 font-mono text-[9.5px] text-[#F4F1EA] placeholder-[#656056] outline-none focus:border-[#10B981]"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                disabled={oauthBusy}
                className="flex flex-1 items-center justify-center gap-1.5 border border-[#10B981] bg-[#10B981] px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase text-[#0B0B0A] hover:brightness-110 disabled:opacity-60"
              >
                <LogIn className="h-3 w-3" />
                {oauthBusy ? 'Waiting for browser...' : 'Connect in Browser'}
              </button>
              <button
                type="button"
                onClick={() => window.signalDeck?.openExternal?.('https://console.cloud.google.com/apis/credentials')}
                className="hw-key px-2 py-1.5 font-mono text-[8.5px] uppercase"
                title="Open Google Cloud Credentials"
              >
                Get ID
              </button>
            </div>
            <div className="font-mono text-[8px] leading-snug text-[#7D786E]">
              Enable <strong>YouTube Data API v3</strong> → Create OAuth Client ID (<strong>Desktop app</strong>). Tokens are encrypted via Windows DPAPI.
            </div>
          </form>
        )}
        {oauthErr && <div className="font-mono text-[9px] text-[#FF4D1C]">{oauthErr}</div>}
      </div>
    </div>
  );
});

export default YtmLibraryPanel;
