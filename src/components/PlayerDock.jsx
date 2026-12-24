import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  ExternalLink,
  PanelLeft,
  PanelRight,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  LogIn,
  Radio,
  Library,
  Heart,
  Compass,
  ListMusic,
  Sparkles,
  PictureInPicture2,
  RefreshCw
} from 'lucide-react';
import { SpotifyMark, YouTubeMusicMark, YouTubeMark } from './ServiceBadges';
import { ytmExec, mergeMediaState, isLightGoogleUrl } from './player/mediaHelpers';
import { isNativeMobile } from '../lib/mobileHttp';

function extractMobileEmbedUrl(url) {
  const s = String(url || '');
  const v = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  if (v) return `https://www.youtube-nocookie.com/embed/${v[1]}?rel=0&modestbranding=1`;
  const l = s.match(/[?&]list=([A-Za-z0-9_-]{10,64})/);
  if (l) return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(l[1])}`;
  return '';
}

const SpotifyCratePanel = lazy(() => import('./player/SpotifyCratePanel'));
const YouTubeFeedPanel = lazy(() => import('./player/YouTubeFeedPanel'));
const YtmDiscoverPanel = lazy(() => import('./player/YtmDiscoverPanel'));
const YtmLibraryPanel = lazy(() => import('./player/YtmLibraryPanel'));
const OnAirTurntablePanel = lazy(() => import('./player/OnAirTurntablePanel'));

const TABS = [
  { id: 'ytmusic', label: 'YT MUSIC', short: 'YTM', color: '#FF0033', icon: YouTubeMusicMark },
  { id: 'youtube', label: 'YOUTUBE', short: 'YT', color: '#FF4D1C', icon: YouTubeMark },
  { id: 'spotify', label: 'SPOTIFY', short: 'SPT', color: '#1DB954', icon: SpotifyMark },
  { id: 'live', label: 'ON AIR', short: 'AIR', color: '#F59E0B', icon: Radio }
];

const IDLE_UNLOAD_MS = 60_000; // Reclaim non-playing hidden webviews after 60s

const NowPlayingFooter = React.memo(function NowPlayingFooter({
  isPlayingAny,
  liveAccent,
  displayTitle,
  displaySub,
  onTransport
}) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#2B2926] bg-[#151513] px-2.5 py-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${isPlayingAny ? 'animate-led-blink' : ''}`}
          style={{ backgroundColor: isPlayingAny ? liveAccent : '#5C584F' }}
        />
        <div className="min-w-0">
          <div className="truncate font-mono text-[10px] font-semibold text-[#F4F1EA]">
            {displayTitle}
          </div>
          <div className="truncate font-mono text-[8.5px] text-[#8E897E]">
            {displaySub}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" onClick={() => onTransport('prev')} className="hw-key flex h-7 w-7 items-center justify-center" title="Previous">
          <SkipBack className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => onTransport('playPause')}
          className="flex h-7 w-8 items-center justify-center border border-black text-[#0E0E0D]"
          style={{ backgroundColor: isPlayingAny ? liveAccent : '#FF4D1C' }}
          title={isPlayingAny ? 'Pause' : 'Play'}
        >
          {isPlayingAny ? <Pause className="h-3 w-3 fill-current" /> : <Play className="ml-0.5 h-3 w-3 fill-current" />}
        </button>
        <button type="button" onClick={() => onTransport('next')} className="hw-key flex h-7 w-7 items-center justify-center" title="Next">
          <SkipForward className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
});

const PlayerDock = React.memo(function PlayerDock({
  mediaCfg = {},
  presets,
  onUpdateConfig,
  onAskAboutMedia,
  pendingYoutubeUrl,
  onClearPendingYoutubeUrl,
  mediaFeeds,
  onRefreshFeeds,
  newsCount = 0
}) {
  const isMobile = isNativeMobile();
  const activeTab = mediaCfg.activeTab || 'ytmusic';
  const dockSide = mediaCfg.dockSide === 'left' ? 'left' : 'right';
  const collapsed = Boolean(mediaCfg.collapsed);
  const expanded = Boolean(mediaCfg.expanded);
  const ytmMode = mediaCfg.ytmMode === 'discover' ? 'discover' : mediaCfg.ytmMode === 'library' ? 'library' : (isMobile && mediaCfg.ytmMode !== 'app' ? 'discover' : 'app');
  const ytMode = mediaCfg.ytMode === 'app' ? 'app' : 'feed';
  const spotifyMode = mediaCfg.spotifyMode === 'web' ? 'web' : 'embed';

  // Local SMTC media subscription (keeps App.jsx & dashboard from re-rendering on playback updates)
  const thumbCacheRef = useRef(new Map());
  const [mediaState, setMediaState] = useState({ available: false, connected: false, sessions: [], activeSession: null });

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;
    api.getMediaState?.().then((s) => s && setMediaState((prev) => mergeMediaState(prev, s, thumbCacheRef.current))).catch(() => {});
    const unsub = api.onMediaUpdated?.((s) => {
      if (s) setMediaState((prev) => mergeMediaState(prev, s, thumbCacheRef.current));
    });
    return () => typeof unsub === 'function' && unsub();
  }, []);

  const [googleAuth, setGoogleAuth] = useState({ connected: false, hasClientId: false, clientIdPreview: '', channelTitle: '', fetchedAt: null, playlists: [] });
  const [oauthFormSignal, setOauthFormSignal] = useState(0);
  const [ytFeedsRefreshing, setYtFeedsRefreshing] = useState(false);
  const [showYtLoginNotice, setShowYtLoginNotice] = useState(false);
  const [chromeUA, setChromeUA] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [muted, setMuted] = useState(false);
  const toastTimerRef = useRef(null);

  // Lazy-mount webviews on first visit, keep alive while playing, auto-reclaim idle hidden webviews
  const [mountedViews, setMountedViews] = useState(() => ({
    ytmusic: activeTab === 'ytmusic' && ytmMode === 'app',
    youtube: activeTab === 'youtube' && ytMode === 'app',
    spotifyWeb: activeTab === 'spotify' && spotifyMode === 'web'
  }));

  const [initialYtUrl, setInitialYtUrl] = useState(mediaCfg.lastYoutubeUrl || 'https://www.youtube.com/');
  const [initialYtmUrl, setInitialYtmUrl] = useState(mediaCfg.lastYtMusicUrl || 'https://music.youtube.com/');
  const [initialSpotUrl, setInitialSpotUrl] = useState('https://open.spotify.com/');

  const ytmWvRef = useRef(null);
  const ytWvRef = useRef(null);
  const spotWvRef = useRef(null);
  const ytmReadyRef = useRef(false);
  const ytReadyRef = useRef(false);
  const ytmUrlRef = useRef(mediaCfg.lastYtMusicUrl || 'https://music.youtube.com/');
  const ytUrlRef = useRef(mediaCfg.lastYoutubeUrl || 'https://www.youtube.com/');
  const spotUrlRef = useRef('https://open.spotify.com/');
  const queuedYtmUrlRef = useRef(null);
  const queuedYtUrlRef = useRef(null);

  const [ytmInfo, setYtmInfo] = useState({ title: '', artist: '', thumb: '', playing: false, url: 'https://music.youtube.com/', canBack: false, canFwd: false, signedIn: null, loading: false, lightBg: false });
  const [ytInfo, setYtInfo] = useState({ title: '', url: 'https://www.youtube.com/', playing: false, canBack: false, canFwd: false, loading: false, lightBg: false });
  const [spotWebInfo, setSpotWebInfo] = useState({ title: '', url: 'https://open.spotify.com/', canBack: false, canFwd: false, loading: false });

  ytmUrlRef.current = ytmInfo.url;
  ytUrlRef.current = ytInfo.url;
  spotUrlRef.current = spotWebInfo.url;

  const ytmVisible = !collapsed && activeTab === 'ytmusic' && ytmMode === 'app';
  const ytVisible = !collapsed && activeTab === 'youtube' && ytMode === 'app';
  const spotWebVisible = !collapsed && activeTab === 'spotify' && spotifyMode === 'web';

  // Ensure active webview is mounted
  useEffect(() => {
    setMountedViews((prev) => {
      const nextYtm = prev.ytmusic || (activeTab === 'ytmusic' && ytmMode === 'app');
      const nextYt = prev.youtube || (activeTab === 'youtube' && ytMode === 'app');
      const nextSpot = prev.spotifyWeb || (activeTab === 'spotify' && spotifyMode === 'web');
      if (nextYtm === prev.ytmusic && nextYt === prev.youtube && nextSpot === prev.spotifyWeb) return prev;
      return { ytmusic: nextYtm, youtube: nextYt, spotifyWeb: nextSpot };
    });
  }, [activeTab, ytmMode, ytMode, spotifyMode]);

  // Idle reclamation for hidden, non-playing webviews (saves 250-450 MB per unused webview!)
  useEffect(() => {
    if (!mountedViews.ytmusic || ytmVisible || ytmInfo.playing) return;
    const t = setTimeout(() => {
      if (ytmUrlRef.current) setInitialYtmUrl(ytmUrlRef.current);
      setMountedViews((p) => (p.ytmusic ? { ...p, ytmusic: false } : p));
    }, IDLE_UNLOAD_MS);
    return () => clearTimeout(t);
  }, [mountedViews.ytmusic, ytmVisible, ytmInfo.playing]);

  useEffect(() => {
    if (!mountedViews.youtube || ytVisible || ytInfo.playing) return;
    const t = setTimeout(() => {
      if (ytUrlRef.current) setInitialYtUrl(ytUrlRef.current);
      setMountedViews((p) => (p.youtube ? { ...p, youtube: false } : p));
    }, IDLE_UNLOAD_MS);
    return () => clearTimeout(t);
  }, [mountedViews.youtube, ytVisible, ytInfo.playing]);

  useEffect(() => {
    if (!mountedViews.spotifyWeb || spotWebVisible) return;
    const t = setTimeout(() => {
      if (spotUrlRef.current) setInitialSpotUrl(spotUrlRef.current);
      setMountedViews((p) => (p.spotifyWeb ? { ...p, spotifyWeb: false } : p));
    }, IDLE_UNLOAD_MS);
    return () => clearTimeout(t);
  }, [mountedViews.spotifyWeb, spotWebVisible]);

  const flash = useCallback((msg) => {
    setStatusMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setStatusMsg((cur) => (cur === msg ? '' : cur)), 2400);
  }, []);

  useEffect(() => () => toastTimerRef.current && clearTimeout(toastTimerRef.current), []);

  useEffect(() => {
    window.signalDeck?.getCleanUserAgent?.().then((ua) => ua && setChromeUA(ua)).catch(() => {});
    window.signalDeck?.getGoogleAuthStatus?.().then((st) => st && setGoogleAuth(st)).catch(() => {});
  }, []);

  useEffect(() => {
    const u1 = window.signalDeck?.onGoogleAuthUpdated?.((st) => st && setGoogleAuth(st));
    const u2 = window.signalDeck?.onGoogleLoginHelp?.(() => {
      if (activeTab === 'youtube') {
        setShowYtLoginNotice(true);
        flash('Google blocks embedded login inside YouTube — see options above');
      } else {
        onUpdateConfig?.({ media: { activeTab: 'ytmusic', ytmMode: 'library', collapsed: false } });
        flash('Google blocks embedded login — use Library to import or connect via Brave/Chrome');
      }
    });
    return () => {
      if (typeof u1 === 'function') u1();
      if (typeof u2 === 'function') u2();
    };
  }, [activeTab, flash, onUpdateConfig]);

  useEffect(() => {
    const unsub = window.signalDeck?.onMediaAuthComplete?.(({ partition }) => {
      if (partition === 'persist:google_media') {
        const ytmUrl = 'https://music.youtube.com/library/playlists';
        if (ytmWvRef.current && ytmReadyRef.current) {
          try { ytmWvRef.current.loadURL(ytmUrl); } catch {}
        } else {
          queuedYtmUrlRef.current = ytmUrl;
        }
        if (ytWvRef.current && ytReadyRef.current) {
          try { ytWvRef.current.reload(); } catch {}
        }
        flash('Signed in to Google — loading your playlists!');
      } else if (partition === 'persist:spotify') {
        if (spotWvRef.current) {
          try { spotWvRef.current.reload(); } catch {}
        }
        flash('Signed in to Spotify!');
      }
    });
    return () => typeof unsub === 'function' && unsub();
  }, [flash]);

  // Handle video click sent from workspace TV / RADAR tab
  useEffect(() => {
    if (!pendingYoutubeUrl) return;
    if (!mountedViews.youtube) {
      setInitialYtUrl(pendingYoutubeUrl);
      queuedYtUrlRef.current = null;
      setMountedViews((prev) => ({ ...prev, youtube: true }));
    } else if (ytWvRef.current && ytReadyRef.current) {
      try { ytWvRef.current.loadURL(pendingYoutubeUrl); } catch {}
      queuedYtUrlRef.current = null;
    } else {
      queuedYtUrlRef.current = pendingYoutubeUrl;
    }
    onUpdateConfig?.({ media: { activeTab: 'youtube', ytMode: 'app', collapsed: false } });
    onClearPendingYoutubeUrl?.();
  }, [pendingYoutubeUrl, mountedViews.youtube, onClearPendingYoutubeUrl, onUpdateConfig]);

  // Attach listeners to YouTube Music <webview>
  useEffect(() => {
    const wv = ytmWvRef.current;
    if (!wv || !mountedViews.ytmusic || !chromeUA) return;

    const syncNav = () => {
      try {
        const cur = wv.getURL?.() || '';
        const nextLight = cur ? isLightGoogleUrl(cur) : false;
        const canBack = Boolean(wv.canGoBack?.());
        const canFwd = Boolean(wv.canGoForward?.());
        setYtmInfo((prev) => {
          const url = cur || prev.url;
          if (prev.url === url && prev.lightBg === (cur ? nextLight : prev.lightBg) && prev.canBack === canBack && prev.canFwd === canFwd) {
            return prev;
          }
          return { ...prev, url, lightBg: cur ? nextLight : prev.lightBg, canBack, canFwd };
        });
      } catch {}
    };
    const onDomReady = () => {
      ytmReadyRef.current = true;
      syncNav();
      if (queuedYtmUrlRef.current) {
        const nextUrl = queuedYtmUrlRef.current;
        queuedYtmUrlRef.current = null;
        try { wv.loadURL(nextUrl); } catch {}
      }
    };
    const onStart = () => setYtmInfo((p) => (p.loading ? p : { ...p, loading: true }));
    const onStop = () => {
      setYtmInfo((p) => (p.loading ? { ...p, loading: false } : p));
      syncNav();
    };
    const onPlay = () => setYtmInfo((p) => (p.playing ? p : { ...p, playing: true }));
    const onPause = () => setYtmInfo((p) => (p.playing ? { ...p, playing: false } : p));
    const onTitle = (e) => {
      const raw = String(e.title || '').replace(/\s*-\s*YouTube Music\s*$/i, '').trim();
      if (raw && raw.toLowerCase() !== 'youtube music') {
        setYtmInfo((p) => (p.title === raw ? p : { ...p, title: raw }));
      }
    };

    wv.addEventListener('dom-ready', onDomReady);
    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', syncNav);
    wv.addEventListener('did-navigate-in-page', syncNav);
    wv.addEventListener('media-started-playing', onPlay);
    wv.addEventListener('media-paused', onPause);
    wv.addEventListener('page-title-updated', onTitle);

    return () => {
      ytmReadyRef.current = false;
      wv.removeEventListener('dom-ready', onDomReady);
      wv.removeEventListener('did-start-loading', onStart);
      wv.removeEventListener('did-stop-loading', onStop);
      wv.removeEventListener('did-navigate', syncNav);
      wv.removeEventListener('did-navigate-in-page', syncNav);
      wv.removeEventListener('media-started-playing', onPlay);
      wv.removeEventListener('media-paused', onPause);
      wv.removeEventListener('page-title-updated', onTitle);
    };
  }, [mountedViews.ytmusic, chromeUA]);

  // Adaptive, visibility-aware poll for YT Music metadata (0 polling when hidden/idle on other tabs!)
  const shouldPollYtm = mountedViews.ytmusic && chromeUA && (ytmVisible || ytmInfo.playing);
  useEffect(() => {
    if (!shouldPollYtm) return;
    let timer = null;

    const runPoll = () => {
      const wv = ytmWvRef.current;
      if (document.hidden || !wv || !ytmReadyRef.current || !wv.executeJavaScript) return;
      wv.executeJavaScript(`(() => {
        try {
          const t = document.querySelector('ytmusic-player-bar .title')?.textContent?.trim() || '';
          const by = document.querySelector('ytmusic-player-bar .byline')?.textContent?.trim()?.replace(/\\s+/g,' ') || '';
          const img = document.querySelector('ytmusic-player-bar img.image')?.getAttribute('src') || '';
          const playBtn = document.querySelector('#play-pause-button button') || document.querySelector('#play-pause-button');
          const lbl = (playBtn?.getAttribute('aria-label') || playBtn?.getAttribute('title') || '').toLowerCase();
          const playing = Boolean(t && lbl.includes('pause'));
          const hasSignIn = Boolean(document.querySelector('ytmusic-nav-bar a.sign-in-link, a.sign-in-link, ytmusic-guide-signin-promo-renderer, a[href*="accounts.google.com/ServiceLogin"]'));
          const hasAvatar = Boolean(document.querySelector('ytmusic-settings-button img#img, ytmusic-nav-bar button#avatar-btn img'));
          const signedIn = hasAvatar ? true : hasSignIn ? false : null;
          return { t, by, img, playing, signedIn };
        } catch (e) { return null; }
      })()`)
        .then((res) => {
          if (!res) return;
          setYtmInfo((prev) => {
            const title = res.t || prev.title;
            const artist = res.by || prev.artist;
            const thumb = res.img || prev.thumb;
            const playing = Boolean(res.playing);
            const signedIn = res.signedIn !== null ? res.signedIn : prev.signedIn;
            if (prev.title === title && prev.artist === artist && prev.thumb === thumb && prev.playing === playing && prev.signedIn === signedIn) {
              return prev;
            }
            return { ...prev, title, artist, thumb, playing, signedIn };
          });
        })
        .catch(() => {});
    };

    const pollMs = ytmInfo.playing ? 3000 : 9000;
    const start = () => {
      if (timer || document.hidden) return;
      runPoll();
      timer = setInterval(runPoll, pollMs);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [shouldPollYtm, ytmInfo.playing]);

  // Attach listeners to YouTube <webview>
  useEffect(() => {
    const wv = ytWvRef.current;
    if (!wv || !mountedViews.youtube || !chromeUA) return;
    const syncNav = () => {
      try {
        const cur = wv.getURL?.() || '';
        const nextLight = cur ? isLightGoogleUrl(cur) : false;
        const canBack = Boolean(wv.canGoBack?.());
        const canFwd = Boolean(wv.canGoForward?.());
        setYtInfo((prev) => {
          const url = cur || prev.url;
          if (prev.url === url && prev.lightBg === (cur ? nextLight : prev.lightBg) && prev.canBack === canBack && prev.canFwd === canFwd) {
            return prev;
          }
          return { ...prev, url, lightBg: cur ? nextLight : prev.lightBg, canBack, canFwd };
        });
      } catch {}
    };
    const onDomReady = () => {
      ytReadyRef.current = true;
      syncNav();
      if (queuedYtUrlRef.current) {
        const nextUrl = queuedYtUrlRef.current;
        queuedYtUrlRef.current = null;
        try { wv.loadURL(nextUrl); } catch {}
      }
    };
    const onStart = () => setYtInfo((p) => (p.loading ? p : { ...p, loading: true }));
    const onStop = () => {
      setYtInfo((p) => (p.loading ? { ...p, loading: false } : p));
      syncNav();
    };
    const onPlay = () => setYtInfo((p) => (p.playing ? p : { ...p, playing: true }));
    const onPause = () => setYtInfo((p) => (p.playing ? { ...p, playing: false } : p));
    const onTitle = (e) => {
      const raw = String(e.title || '').replace(/\s*-\s*YouTube\s*$/i, '').trim();
      setYtInfo((p) => (p.title === raw ? p : { ...p, title: raw }));
    };
    wv.addEventListener('dom-ready', onDomReady);
    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', syncNav);
    wv.addEventListener('did-navigate-in-page', syncNav);
    wv.addEventListener('media-started-playing', onPlay);
    wv.addEventListener('media-paused', onPause);
    wv.addEventListener('page-title-updated', onTitle);
    return () => {
      ytReadyRef.current = false;
      wv.removeEventListener('dom-ready', onDomReady);
      wv.removeEventListener('did-start-loading', onStart);
      wv.removeEventListener('did-stop-loading', onStop);
      wv.removeEventListener('did-navigate', syncNav);
      wv.removeEventListener('did-navigate-in-page', syncNav);
      wv.removeEventListener('media-started-playing', onPlay);
      wv.removeEventListener('media-paused', onPause);
      wv.removeEventListener('page-title-updated', onTitle);
    };
  }, [mountedViews.youtube, chromeUA]);

  // Attach listeners to Spotify Web <webview>
  useEffect(() => {
    const wv = spotWvRef.current;
    if (!wv || !mountedViews.spotifyWeb || !chromeUA) return;
    const syncNav = () => {
      try {
        const cur = wv.getURL?.() || '';
        const canBack = Boolean(wv.canGoBack?.());
        const canFwd = Boolean(wv.canGoForward?.());
        setSpotWebInfo((prev) => {
          const url = cur || prev.url;
          if (prev.url === url && prev.canBack === canBack && prev.canFwd === canFwd) return prev;
          return { ...prev, url, canBack, canFwd };
        });
      } catch {}
    };
    const onStart = () => setSpotWebInfo((p) => (p.loading ? p : { ...p, loading: true }));
    const onStop = () => {
      setSpotWebInfo((p) => (p.loading ? { ...p, loading: false } : p));
      syncNav();
    };
    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', syncNav);
    wv.addEventListener('did-navigate-in-page', syncNav);
    return () => {
      wv.removeEventListener('did-start-loading', onStart);
      wv.removeEventListener('did-stop-loading', onStop);
      wv.removeEventListener('did-navigate', syncNav);
      wv.removeEventListener('did-navigate-in-page', syncNav);
    };
  }, [mountedViews.spotifyWeb, chromeUA]);

  // Apply mute state to all mounted webviews
  useEffect(() => {
    [ytmWvRef.current, ytWvRef.current, spotWvRef.current].forEach((wv) => {
      if (wv && typeof wv.setAudioMuted === 'function') {
        try { wv.setAudioMuted(muted); } catch {}
      }
    });
  }, [muted, mountedViews, chromeUA]);

  const smtcSession = mediaState?.activeSession || null;
  const smtcSessions = mediaState?.sessions || [];
  const isPlayingAny = Boolean(ytmInfo.playing || ytInfo.playing || smtcSession?.isPlaying);
  const liveAccent = ytmInfo.playing ? '#FF0033' : ytInfo.playing ? '#FF4D1C' : smtcSession?.platformColor || '#FF4D1C';

  const sendTransport = useCallback(
    (action) => {
      if (activeTab === 'youtube' && ytWvRef.current && ytReadyRef.current) {
        if (action === 'playPause') ytmExec(ytWvRef.current, "(document.querySelector('.ytp-play-button'))?.click()");
        if (action === 'next') ytmExec(ytWvRef.current, "(document.querySelector('.ytp-next-button'))?.click()");
        return;
      }
      if (
        (activeTab === 'ytmusic' || (activeTab === 'live' && ytmInfo.playing) || (!smtcSession && ytmInfo.title)) &&
        ytmWvRef.current &&
        ytmReadyRef.current
      ) {
        if (action === 'playPause') {
          ytmExec(ytmWvRef.current, "(document.querySelector('#play-pause-button button') || document.querySelector('#play-pause-button'))?.click()");
        }
        if (action === 'next') {
          ytmExec(ytmWvRef.current, "(document.querySelector('.next-button button') || document.querySelector('.next-button'))?.click()");
        }
        if (action === 'prev') {
          ytmExec(ytmWvRef.current, "(document.querySelector('.previous-button button') || document.querySelector('.previous-button'))?.click()");
        }
        return;
      }
      window.signalDeck?.mediaControl?.(action);
    },
    [activeTab, ytmInfo.playing, ytmInfo.title, smtcSession]
  );

  const switchTab = useCallback(
    (tabId) => {
      onUpdateConfig?.({ media: { activeTab: tabId, collapsed: false } });
    },
    [onUpdateConfig]
  );

  const flipDockSide = useCallback(() => {
    onUpdateConfig?.({ media: { dockSide: dockSide === 'right' ? 'left' : 'right' } });
    flash(`Player shifted to ${dockSide === 'right' ? 'left' : 'right'}`);
  }, [dockSide, flash, onUpdateConfig]);

  const navWv = (action) => {
    const wv = activeTab === 'youtube' ? ytWvRef.current : activeTab === 'spotify' ? spotWvRef.current : ytmWvRef.current;
    if (!wv) return;
    try {
      if (action === 'back' && wv.canGoBack?.()) wv.goBack();
      if (action === 'fwd' && wv.canGoForward?.()) wv.goForward();
      if (action === 'reload') wv.reload();
      if (action === 'home') {
        wv.loadURL(
          activeTab === 'youtube'
            ? 'https://www.youtube.com/'
            : activeTab === 'spotify'
            ? 'https://open.spotify.com/'
            : 'https://music.youtube.com/'
        );
      }
    } catch {}
  };

  const openGoogleSignIn = useCallback(() => {
    onUpdateConfig?.({ media: { activeTab: 'ytmusic', ytmMode: 'library', collapsed: false } });
    setOauthFormSignal((n) => n + 1);
  }, [onUpdateConfig]);

  const dismissYtLoginNotice = useCallback(() => setShowYtLoginNotice(false), []);

  const openSpotifySignIn = () => {
    window.signalDeck?.openMediaAuth?.({
      partition: 'persist:spotify',
      url: 'https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F',
      title: 'Sign in to Spotify'
    });
  };

  const loadIntoYt = useCallback(
    (url, label) => {
      if (!url) return;
      if (isMobile) {
        setInitialYtUrl(url);
        setMountedViews((p) => ({ ...p, youtube: true }));
      } else if (!mountedViews.youtube) {
        setInitialYtUrl(url);
        queuedYtUrlRef.current = null;
        setMountedViews((p) => ({ ...p, youtube: true }));
      } else if (ytWvRef.current && ytReadyRef.current) {
        try { ytWvRef.current.loadURL(url); } catch {}
      } else {
        queuedYtUrlRef.current = url;
      }
      onUpdateConfig?.({ media: { activeTab: 'youtube', ytMode: 'app', collapsed: false } });
      if (label) flash(`Playing: ${label}`);
    },
    [isMobile, mountedViews.youtube, onUpdateConfig, flash]
  );

  const loadIntoYtm = useCallback(
    (url, label) => {
      if (!url) return;
      if (isMobile) {
        setInitialYtmUrl(url);
        setMountedViews((p) => ({ ...p, ytmusic: true }));
      } else if (!mountedViews.ytmusic) {
        setInitialYtmUrl(url);
        queuedYtmUrlRef.current = null;
        setMountedViews((p) => ({ ...p, ytmusic: true }));
      } else if (ytmWvRef.current && ytmReadyRef.current) {
        try { ytmWvRef.current.loadURL(url); } catch {}
      } else {
        queuedYtmUrlRef.current = url;
      }
      onUpdateConfig?.({ media: { activeTab: 'ytmusic', ytmMode: 'app', collapsed: false } });
      if (label) flash(`Playing: ${label}`);
    },
    [isMobile, mountedViews.ytmusic, onUpdateConfig, flash]
  );

  const handleRefreshYtDockFeeds = async () => {
    if (ytFeedsRefreshing || !onRefreshFeeds) return;
    setYtFeedsRefreshing(true);
    try {
      await onRefreshFeeds();
      flash('Updated YouTube subscription feed');
    } finally {
      setYtFeedsRefreshing(false);
    }
  };

  const importedPlaylists = useMemo(
    () => (Array.isArray(mediaCfg.savedYtmPlaylists) ? mediaCfg.savedYtmPlaylists : []),
    [mediaCfg.savedYtmPlaylists]
  );
  const allLibraryPlaylists = useMemo(() => {
    const map = new Map();
    for (const p of [...(googleAuth.playlists || []), ...importedPlaylists]) {
      if (p?.listId && !map.has(p.listId)) map.set(p.listId, p);
    }
    return Array.from(map.values());
  }, [googleAuth.playlists, importedPlaylists]);

  const openPopout = () => {
    const curUrl = ytInfo.url || '';
    const vMatch = curUrl.match(/[?&]v=([A-Za-z0-9_-]{11})/);
    const lMatch = curUrl.match(/[?&]list=([A-Za-z0-9_-]{10,64})/);
    if (vMatch || lMatch) {
      window.signalDeck?.openMediaPopout?.({
        kind: activeTab === 'ytmusic' ? 'ytmusic' : 'youtube',
        videoId: vMatch?.[1],
        listId: lMatch?.[1],
        title: ytInfo.title || ytmInfo.title || 'SignalDeck PiP'
      });
    } else {
      flash('Open a video first to pop out PiP');
    }
  };

  const activeTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];
  const displayTitle = ytmInfo.playing
    ? ytmInfo.title
    : ytInfo.playing
    ? ytInfo.title
    : smtcSession?.title || ytmInfo.title || 'Ready to play';
  const displaySub = ytmInfo.playing
    ? ytmInfo.artist || 'YouTube Music'
    : ytInfo.playing
    ? 'YouTube'
    : smtcSession?.artist || smtcSession?.platformLabel || (ytmInfo.signedIn === false ? 'Sign in for your playlists' : 'YouTube Music · Library');

  const canGoBack = activeTab === 'youtube' ? ytInfo.canBack : activeTab === 'spotify' ? spotWebInfo.canBack : ytmInfo.canBack;
  const canGoFwd = activeTab === 'youtube' ? ytInfo.canFwd : activeTab === 'spotify' ? spotWebInfo.canFwd : ytmInfo.canFwd;
  const isLoading = activeTab === 'youtube' ? ytInfo.loading : activeTab === 'spotify' ? spotWebInfo.loading : ytmInfo.loading;
  const customChannelsCount = (mediaCfg.customYoutubeChannels || []).length;

  return (
    <aside
      className={`sd-contain-widget relative flex h-full w-full shrink-0 flex-col overflow-hidden bg-[#111110] text-[#F4F1EA] ${
        dockSide === 'left' ? 'border-r border-[#2C2A27]' : 'border-l border-[#2C2A27]'
      }`}
    >
      {/* Accent edge */}
      <div className="h-[3px] w-full shrink-0 transition-colors duration-200" style={{ backgroundColor: activeTabMeta.color }} />

      {/* === COLLAPSED SLIM VERTICAL HARDWARE RAIL === */}
      {collapsed && (
        <div className="flex flex-1 flex-col items-center justify-between py-3">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateConfig?.({ media: { collapsed: false } })}
              className="hw-key flex h-9 w-9 items-center justify-center"
              title="Expand Player Dock"
            >
              {dockSide === 'right' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => sendTransport('playPause')}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#3B3833] text-[#FAF7F0] shadow"
              style={{ backgroundColor: isPlayingAny ? liveAccent : '#23211E' }}
              title={isPlayingAny ? 'Pause' : 'Play'}
            >
              {isPlayingAny ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
            </button>

            <div className="my-1 h-px w-6 bg-[#2C2A27]" />

            {TABS.map((t) => {
              const Icon = t.icon;
              const isAct = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => switchTab(t.id)}
                  className="flex h-9 w-9 flex-col items-center justify-center gap-0.5 border transition-colors"
                  style={{
                    borderColor: isAct ? t.color : '#2B2926',
                    backgroundColor: isAct ? `${t.color}22` : '#171614',
                    color: isAct ? t.color : '#9E988C'
                  }}
                  title={`Open ${t.label}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="hw-key flex h-8 w-8 items-center justify-center"
              title={muted ? 'Unmute Player' : 'Mute Player'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-[#FF4D1C]" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={flipDockSide}
              className="hw-key flex h-8 w-8 items-center justify-center"
              title={`Shift player to ${dockSide === 'right' ? 'Left' : 'Right'}`}
            >
              {dockSide === 'right' ? <PanelLeft className="h-3.5 w-3.5" /> : <PanelRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* === FULL DOCKED PLAYER HEADER === */}
      {!collapsed && (
        <div className="flex shrink-0 flex-col border-b border-[#2B2926] bg-[#151513]">
          <div className="flex items-center justify-between gap-1 px-2 pt-2">
            <div className="flex min-w-0 items-center gap-1 overflow-hidden">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => switchTab(t.id)}
                    className="flex h-7 shrink-0 items-center gap-1 px-1.5 font-mono text-[8.5px] font-bold uppercase tracking-[0.06em] transition-colors"
                    style={
                      active
                        ? { backgroundColor: t.color, color: '#0E0E0D', border: `1px solid ${t.color}` }
                        : { backgroundColor: '#1B1A18', color: '#A39E93', border: '1px solid #2F2D29' }
                    }
                    title={t.label}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{t.short}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              {!isMobile && (
                <>
                  <button type="button" onClick={() => setMuted((m) => !m)} className="hw-key flex h-6 w-6 items-center justify-center" title={muted ? 'Unmute' : 'Mute'}>
                    {muted ? <VolumeX className="h-3 w-3 text-[#FF4D1C]" /> : <Volume2 className="h-3 w-3" />}
                  </button>
                  <button type="button" onClick={flipDockSide} className="hw-key hidden h-6 w-6 items-center justify-center min-[901px]:flex" title={`Move player to ${dockSide === 'right' ? 'LEFT' : 'RIGHT'}`}>
                    {dockSide === 'right' ? <PanelLeft className="h-3 w-3" /> : <PanelRight className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { expanded: !expanded } })}
                    className={`hw-key hidden h-6 w-6 items-center justify-center min-[901px]:flex ${expanded ? '!border-[#FF4D1C] !text-[#FF4D1C]' : ''}`}
                    title={expanded ? 'Standard dock width' : 'Theater wide mode'}
                  >
                    {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                  </button>
                  <button type="button" onClick={() => onUpdateConfig?.({ media: { collapsed: true } })} className="hw-key hidden h-6 w-6 items-center justify-center min-[901px]:flex" title="Collapse to slim rail (audio keeps playing)">
                    {dockSide === 'right' ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2">
            {activeTab === 'ytmusic' && (
              <>
                <div className="flex min-w-0 flex-wrap items-center gap-1">
                  {!isMobile && (
                    <>
                      <button type="button" disabled={!canGoBack} onClick={() => navWv('back')} className="hw-key p-1 disabled:opacity-30" title="Back"><ArrowLeft className="h-3 w-3" /></button>
                      <button type="button" disabled={!canGoFwd} onClick={() => navWv('fwd')} className="hw-key p-1 disabled:opacity-30" title="Forward"><ArrowRight className="h-3 w-3" /></button>
                      <button type="button" onClick={() => navWv('reload')} className="hw-key p-1" title="Reload"><RotateCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} /></button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateConfig?.({ media: { ytmMode: 'app' } });
                          try { ytmWvRef.current?.loadURL('https://music.youtube.com/'); } catch {}
                        }}
                        className="hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase"
                        title="YouTube Music Home"
                      >
                        <Home className="h-2.5 w-2.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { ytmMode: ytmMode === 'library' ? 'app' : 'library' } })}
                    className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase text-[#F4F1EA] ${
                      ytmMode === 'library' ? '!border-[#FF0033] !bg-[#FF0033]/20 !text-[#FAF7F0]' : ''
                    }`}
                    title="My Playlists, Imported Links & Google Sync"
                  >
                    <ListMusic className="h-2.5 w-2.5 text-[#FF0033]" />
                    <span>Library{allLibraryPlaylists.length ? ` (${allLibraryPlaylists.length})` : ''}</span>
                    {googleAuth.connected && <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadIntoYtm('https://music.youtube.com/', 'YT Music')}
                    className="hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase"
                    title="Live YouTube Music Player"
                  >
                    <Heart className="h-2.5 w-2.5 text-[#FF0033]" />
                    <span>Player</span>
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { ytmMode: ytmMode === 'discover' ? 'app' : 'discover' } })}
                    className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase ${ytmMode === 'discover' ? '!border-[#FF0033] !text-[#FF4D6D]' : ''}`}
                    title={ytmMode === 'discover' ? 'Back to live player' : 'Fast search & radio'}
                  >
                    {ytmMode === 'discover' ? <Library className="h-2.5 w-2.5" /> : <Compass className="h-2.5 w-2.5" />}
                    <span>{ytmMode === 'discover' ? 'App' : 'Find'}</span>
                  </button>
                </div>
              </>
            )}

            {activeTab === 'youtube' && (
              <>
                <div className="flex min-w-0 items-center gap-1">
                  {ytMode === 'app' && (
                    <>
                      <button type="button" disabled={!canGoBack} onClick={() => navWv('back')} className="hw-key p-1 disabled:opacity-30" title="Back"><ArrowLeft className="h-3 w-3" /></button>
                      <button type="button" disabled={!canGoFwd} onClick={() => navWv('fwd')} className="hw-key p-1 disabled:opacity-30" title="Forward"><ArrowRight className="h-3 w-3" /></button>
                      <button type="button" onClick={() => navWv('reload')} className="hw-key p-1" title="Reload"><RotateCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} /></button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { ytMode: 'feed' } })}
                    className={`hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] font-bold uppercase ${
                      ytMode === 'feed' ? '!border-[#FF4D1C] !bg-[#FF4D1C]/20 !text-[#FAF7F0]' : ''
                    }`}
                    title="Your YouTube Subscriptions Feed & Search"
                  >
                    <Compass className="h-2.5 w-2.5 text-[#FF4D1C]" />
                    Feed ({(mediaFeeds?.videos || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { ytMode: 'app' } })}
                    className={`hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] font-bold uppercase ${
                      ytMode === 'app' ? '!border-[#FF4D1C] !bg-[#FF4D1C]/20 !text-[#FAF7F0]' : ''
                    }`}
                    title="Full YouTube Video Player"
                  >
                    <Play className="h-2.5 w-2.5 text-[#FF4D1C]" />
                    Player
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {ytMode === 'feed' && (
                    <button type="button" onClick={handleRefreshYtDockFeeds} disabled={ytFeedsRefreshing} className="hw-key p-1" title="Refresh subscription feed">
                      <RefreshCw className={`h-3 w-3 ${ytFeedsRefreshing ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowYtLoginNotice((v) => !v)}
                    className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase ${showYtLoginNotice ? '!border-[#FF4D1C] !text-[#FF4D1C]' : ''}`}
                    title="Account / Brave options"
                  >
                    <LogIn className="h-2.5 w-2.5" />
                  </button>
                  <button type="button" onClick={openPopout} className="hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase text-[#FF4D1C]" title="Pop out floating PiP">
                    <PictureInPicture2 className="h-2.5 w-2.5" />
                    PiP
                  </button>
                </div>
              </>
            )}

            {activeTab === 'spotify' && (
              <>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { spotifyMode: 'embed' } })}
                    className={`hw-key px-2 py-1 font-mono text-[8.5px] font-bold uppercase ${spotifyMode === 'embed' ? '!border-[#1DB954] !text-[#1DB954]' : ''}`}
                  >
                    Focus Crate
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { spotifyMode: 'web' } })}
                    className={`hw-key px-2 py-1 font-mono text-[8.5px] font-bold uppercase ${spotifyMode === 'web' ? '!border-[#1DB954] !text-[#1DB954]' : ''}`}
                  >
                    Web Library
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {spotifyMode === 'web' && (
                    <button type="button" onClick={openSpotifySignIn} className="hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#1DB954]">
                      <LogIn className="h-2.5 w-2.5" />
                      Sign In
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.launchMediaApp?.('spotify', 'spotify:', 'app')}
                    className="hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] uppercase"
                    title="Optional: open Spotify Desktop"
                  >
                    <ExternalLink className="h-2.5 w-2.5" />
                  </button>
                </div>
              </>
            )}

            {activeTab === 'live' && (
              <div className="flex w-full items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-[#8E897E]">
                <span>TP-1 Live Turntable</span>
                <button
                  type="button"
                  onClick={() =>
                    onAskAboutMedia?.(
                      displayTitle && displayTitle !== 'Ready to play'
                        ? `I'm listening to "${displayTitle}" (${displaySub}). Recommend 5 matching songs or playlists for deep coding focus.`
                        : `Curate a focus soundtrack (3 YouTube Music playlists + 2 YouTube deep-dive videos) matching today's ${newsCount} tech stories.`
                    )
                  }
                  className="hw-key flex items-center gap-1 px-2 py-1 text-[8.5px] font-bold !text-[#10B981]"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  Ask AGY Vibe
                </button>
              </div>
            )}
          </div>

          {statusMsg && (
            <div className="border-t border-[#2B2926] bg-[#1E1C19] px-3 py-1 font-mono text-[9px] text-[#10B981]">
              {statusMsg}
            </div>
          )}
        </div>
      )}

      {/* === LIVE BODY (KEEP-ALIVE STACK WITH CLEAN ZERO-OVERHEAD HIDING) === */}
      <div className={collapsed ? 'wv-hidden' : 'relative flex-1 overflow-hidden bg-[#0D0D0C]'}>
        {/* Pure-CSS drag shield toggled via html.sd-resizing — zero React re-renders during drag! */}
        <div className="sd-dock-shield pointer-events-none absolute inset-0 z-40 hidden cursor-col-resize bg-transparent" />

        {/* 1) YOUTUBE MUSIC LIVE WEBVIEW (Desktop) / EMBED + LAUNCH (Android) */}
        {mountedViews.ytmusic && (isMobile || chromeUA) && (
          <div className={ytmVisible ? 'absolute inset-0 flex flex-col' : 'wv-hidden'}>
            {isMobile ? (
              <div className="flex flex-1 flex-col bg-[#0D0D0C]">
                {extractMobileEmbedUrl(initialYtmUrl || ytmInfo.url) ? (
                  <iframe
                    src={extractMobileEmbedUrl(initialYtmUrl || ytmInfo.url)}
                    title="YouTube Music Player"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="aspect-video w-full shrink-0 border-0 bg-black"
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                    <YouTubeMusicMark className="h-10 w-10 text-[#FF0033]" />
                    <div className="font-mono text-[11px] font-bold uppercase text-[#F4F1EA]">YouTube Music Mobile</div>
                    <p className="max-w-xs font-mono text-[9.5px] leading-relaxed text-[#9E988C]">
                      Use <strong className="text-[#F4F1EA]">Find</strong> to search songs/playlists and play them right here, or open the full YouTube Music app.
                    </p>
                  </div>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-center gap-2 border-t border-[#2B2926] bg-[#151513] p-3">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { ytmMode: 'discover' } })}
                    className="hw-key flex items-center gap-1.5 px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#FF4D6D]"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Search &amp; Discover
                  </button>
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.openExternal?.(initialYtmUrl || 'https://music.youtube.com/')}
                    className="flex items-center gap-1.5 border border-[#FF0033] bg-[#FF0033] px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#FAF7F0]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open YT Music
                  </button>
                </div>
              </div>
            ) : (
              <>
                {ytmInfo.signedIn === false && !ytmInfo.lightBg && (
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#3A1A20] bg-[#1E1013] px-3 py-1.5">
                    <span className="truncate font-mono text-[9px] text-[#F4D6DC]">
                      Google blocks embedded login — load your playlists via Library
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateConfig?.({ media: { ytmMode: 'library' } })}
                      className="shrink-0 border border-[#FF0033] bg-[#FF0033] px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase text-[#FAF7F0] hover:brightness-110"
                    >
                      My Library
                    </button>
                  </div>
                )}
                <webview
                  ref={ytmWvRef}
                  src={initialYtmUrl}
                  partition="persist:google_media"
                  useragent={chromeUA}
                  allowpopups="true"
                  webpreferences="backgroundThrottling=yes"
                  className="h-full w-full flex-1"
                  style={{ backgroundColor: ytmInfo.lightBg ? '#FFFFFF' : '#030303' }}
                />
              </>
            )}
          </div>
        )}

        {/* 1b) MY LIBRARY */}
        {!collapsed && activeTab === 'ytmusic' && ytmMode === 'library' && (
          <Suspense fallback={<div className="absolute inset-0 bg-[#111110]" />}>
            <YtmLibraryPanel
              allLibraryPlaylists={allLibraryPlaylists}
              savedYtmPlaylists={mediaCfg.savedYtmPlaylists}
              googleAuth={googleAuth}
              onSetGoogleAuth={setGoogleAuth}
              oauthFormSignal={oauthFormSignal}
              onUpdateConfig={onUpdateConfig}
              onPlayYtm={loadIntoYtm}
              onFlash={flash}
            />
          </Suspense>
        )}

        {/* 1c) FAST DISCOVER */}
        {!collapsed && activeTab === 'ytmusic' && ytmMode === 'discover' && (
          <Suspense fallback={<div className="absolute inset-0 bg-[#111110]" />}>
            <YtmDiscoverPanel
              savedYtMusic={mediaCfg.savedYtMusic}
              builtinStations={presets?.ytMusicStations}
              onUpdateConfig={onUpdateConfig}
              onPlayYtm={loadIntoYtm}
              onFlash={flash}
            />
          </Suspense>
        )}

        {/* 2a) YOUTUBE IN-DOCK FEED */}
        {!collapsed && activeTab === 'youtube' && ytMode === 'feed' && (
          <Suspense fallback={<div className="absolute inset-0 bg-[#111110]" />}>
            <YouTubeFeedPanel
              videos={mediaFeeds?.videos}
              customChannelsCount={customChannelsCount}
              showLoginNotice={showYtLoginNotice}
              onDismissLoginNotice={dismissYtLoginNotice}
              onOpenGoogleSignIn={openGoogleSignIn}
              onPlayVideo={loadIntoYt}
            />
          </Suspense>
        )}

        {/* 2b) YOUTUBE FULL LIVE WEBVIEW (Desktop) / EMBED + LAUNCH (Android) */}
        {mountedViews.youtube && (isMobile || chromeUA) && (
          <div className={ytVisible ? 'absolute inset-0 flex flex-col' : 'wv-hidden'}>
            {isMobile ? (
              <div className="flex flex-1 flex-col bg-[#0F0F0F]">
                {extractMobileEmbedUrl(initialYtUrl || ytInfo.url) ? (
                  <iframe
                    src={extractMobileEmbedUrl(initialYtUrl || ytInfo.url)}
                    title="YouTube Player"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="aspect-video w-full shrink-0 border-0 bg-black"
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                    <YouTubeMark className="h-10 w-10 text-[#FF4D1C]" />
                    <div className="font-mono text-[11px] font-bold uppercase text-[#F4F1EA]">YouTube Mobile</div>
                    <p className="max-w-xs font-mono text-[9.5px] leading-relaxed text-[#9E988C]">
                      Pick any video from <strong className="text-[#F4F1EA]">Feed</strong> or search to embed it right here, or launch the YouTube app.
                    </p>
                  </div>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-center gap-2 border-t border-[#2B2926] bg-[#151513] p-3">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { ytMode: 'feed' } })}
                    className="hw-key flex items-center gap-1.5 px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#FF4D1C]"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Feed &amp; Search
                  </button>
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.openExternal?.(initialYtUrl || 'https://www.youtube.com/')}
                    className="flex items-center gap-1.5 border border-[#FF4D1C] bg-[#FF4D1C] px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#FAF7F0]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open YouTube
                  </button>
                </div>
              </div>
            ) : (
              <>
                {showYtLoginNotice && (
                  <div className="flex shrink-0 flex-col gap-2 border-b border-[#4A251B] bg-[#1C1311] px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-mono text-[9px] leading-snug text-[#F4D9D0]">
                        Google blocks interactive login inside <strong>all</strong> embedded desktop windows (both YouTube &amp; YouTube Music).
                        {googleAuth.connected ? ' Your Google account is already synced via OAuth in Library.' : ' Playback & search still work directly here without signing in.'}
                      </div>
                      <button type="button" onClick={dismissYtLoginNotice} className="shrink-0 text-[#9E8A84] hover:text-white">
                        ×
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowYtLoginNotice(false);
                          window.signalDeck?.launchMediaApp?.('youtube', ytInfo.url || 'https://www.youtube.com/feed/subscriptions', 'app');
                        }}
                        className="flex items-center gap-1 border border-[#FF4D1C] bg-[#FF4D1C] px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#FAF7F0] hover:brightness-110"
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        Open Signed-In YT in Brave
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowYtLoginNotice(false);
                          openGoogleSignIn();
                        }}
                        className="hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#10B981]"
                      >
                        <ListMusic className="h-2.5 w-2.5" />
                        Sync Playlists (Google OAuth)
                      </button>
                    </div>
                  </div>
                )}
                <webview
                  ref={ytWvRef}
                  src={initialYtUrl}
                  partition="persist:google_media"
                  useragent={chromeUA}
                  allowpopups="true"
                  webpreferences="backgroundThrottling=yes"
                  className="h-full w-full flex-1"
                  style={{ backgroundColor: ytInfo.lightBg ? '#FFFFFF' : '#0F0F0F' }}
                />
              </>
            )}
          </div>
        )}

        {/* 3a) SPOTIFY FOCUS CRATE */}
        {!collapsed && activeTab === 'spotify' && spotifyMode === 'embed' && (
          <Suspense fallback={<div className="absolute inset-0 bg-[#111110]" />}>
            <SpotifyCratePanel
              lastSpotifyEmbed={mediaCfg.lastSpotifyEmbed}
              savedSpotify={mediaCfg.savedSpotify}
              builtinPresets={presets?.spotifyPresets}
              onUpdateConfig={onUpdateConfig}
              onFlash={flash}
            />
          </Suspense>
        )}

        {/* 3b) SPOTIFY WEB LIBRARY (Desktop) / LAUNCH (Android) */}
        {mountedViews.spotifyWeb && (isMobile || chromeUA) && (
          <div className={spotWebVisible ? 'absolute inset-0 flex flex-col' : 'wv-hidden'}>
            {isMobile ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[#121212] p-6 text-center">
                <SpotifyMark className="h-10 w-10 text-[#1DB954]" />
                <div className="font-mono text-[11px] font-bold uppercase text-[#F4F1EA]">Spotify Mobile Library</div>
                <p className="max-w-xs font-mono text-[9.5px] leading-relaxed text-[#9E988C]">
                  Use <strong className="text-[#F4F1EA]">Focus Crate</strong> for embedded playlists, or open Spotify directly for full DRM playback.
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { spotifyMode: 'embed' } })}
                    className="hw-key px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#1DB954]"
                  >
                    Focus Crate
                  </button>
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.openExternal?.('https://open.spotify.com/')}
                    className="flex items-center gap-1.5 border border-[#1DB954] bg-[#1DB954] px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#0E0E0D]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Spotify
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-[#2B2926] bg-[#161614] px-2.5 py-1 font-mono text-[8.5px] text-[#A39E93]">
                  <span>Full playlist library · Full-track DRM audio requires Spotify app or use YT Music for native playback</span>
                </div>
                <webview
                  ref={spotWvRef}
                  src={initialSpotUrl}
                  partition="persist:spotify"
                  useragent={chromeUA}
                  allowpopups="true"
                  webpreferences="backgroundThrottling=yes"
                  className="h-full w-full flex-1 bg-[#121212]"
                />
              </>
            )}
          </div>
        )}

        {/* 4) ON AIR TURNTABLE */}
        {!collapsed && activeTab === 'live' && (
          <Suspense fallback={<div className="absolute inset-0 bg-[#111110]" />}>
            <OnAirTurntablePanel
              displayTitle={displayTitle}
              displaySub={displaySub}
              isPlayingAny={isPlayingAny}
              liveAccent={liveAccent}
              thumb={ytmInfo.playing ? ytmInfo.thumb : smtcSession?.thumbnailDataUrl || ytmInfo.thumb}
              ytmPlaying={ytmInfo.playing}
              smtcSession={smtcSession}
              smtcSessions={smtcSessions}
              onTransport={sendTransport}
              onSwitchTab={switchTab}
            />
          </Suspense>
        )}
      </div>

      {/* === PERSISTENT NOW-PLAYING MINI TRANSPORT FOOTER === */}
      {!collapsed && (
        <NowPlayingFooter
          isPlayingAny={isPlayingAny}
          liveAccent={liveAccent}
          displayTitle={displayTitle}
          displaySub={displaySub}
          onTransport={sendTransport}
        />
      )}
    </aside>
  );
});

export default PlayerDock;
