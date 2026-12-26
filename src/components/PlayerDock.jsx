import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';
import CollapsePanel from './CollapsePanel';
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
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { SpotifyMark, YouTubeMusicMark, YouTubeMark } from './ServiceBadges';
import {
  ytmExec,
  mergeMediaState,
  isLightGoogleUrl,
  extractVideoAndList,
  WEBVIEW_DARK_SCROLLBAR_CSS,
  YTM_PROBE_JS,
  YT_PROBE_JS,
  buildDeckActionJs
} from './player/mediaHelpers';
import { isNativeMobile } from '../lib/mobileHttp';

function extractMobileEmbedUrl(url) {
  const { videoId, listId } = extractVideoAndList(url);
  if (videoId) return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
  if (listId) return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(listId)}`;
  return '';
}

function sanitizeSafeMediaUrl(url, fallback) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return fallback;
    if (isLightGoogleUrl(url)) return fallback;
    return url;
  } catch {
    return fallback;
  }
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

const WebviewErrorOverlay = React.memo(function WebviewErrorOverlay({ label, error, onRetry, onOpenExternal }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[#10100F] p-6 text-center">
      <AlertTriangle className="h-7 w-7 text-[#FF4D1C]" />
      <div className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#F4F1EA]">
        {label} failed to load
      </div>
      <div className="max-w-xs font-mono text-[9.5px] leading-relaxed text-[#9E988C]">
        {error?.desc || 'Connection interrupted or stream crashed.'}
        {error?.code ? ` (${error.code})` : ''}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onRetry}
          className="border border-[#BF320B] bg-[#BF320B] px-3 py-1.5 font-mono text-[9.5px] font-bold uppercase text-[#FAF7F0] hover:brightness-110"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={onOpenExternal}
          className="hw-key flex items-center gap-1.5 px-3 py-1.5 font-mono text-[9.5px] font-bold uppercase"
        >
          <ExternalLink className="h-3 w-3" />
          Open in Brave
        </button>
      </div>
    </div>
  );
});

const PremiumCompanionCard = React.memo(function PremiumCompanionCard({
  platform,
  browserName,
  smtcSession,
  lastUrl,
  onLaunch,
  onSwitchToDock,
  onOpenLibraryOauth,
  onOpenTurntable
}) {
  const isYtm = platform === 'ytmusic';
  const accent = isYtm ? '#FF0033' : '#FF4D1C';
  const title = isYtm ? 'YouTube Music · Premium' : 'YouTube · Premium';
  const activeMatches = smtcSession && (isYtm ? smtcSession.platform === 'ytmusic' : smtcSession.platform === 'youtube');
  const quickLinks = isYtm
    ? [
        { label: 'YT Music Home', url: 'https://music.youtube.com/' },
        { label: 'Liked Music', url: 'https://music.youtube.com/playlist?list=LM' },
        { label: 'Library Playlists', url: 'https://music.youtube.com/library/playlists' }
      ]
    : [
        { label: 'YouTube Home', url: 'https://www.youtube.com/' },
        { label: 'Subscriptions', url: 'https://www.youtube.com/feed/subscriptions' },
        { label: 'Watch Later', url: 'https://www.youtube.com/playlist?list=WL' }
      ];

  return (
    <div className="sd-panel-fade hw-scroll sd-main-scroll absolute inset-0 flex flex-col gap-3 overflow-y-auto bg-[#111110] p-4">
      <div className="hw-well space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: accent }}>
            {isYtm ? <YouTubeMusicMark className="h-4 w-4" /> : <YouTubeMark className="h-4 w-4" />}
            <span>{title}</span>
          </div>
          <span className="border border-[#10B981]/50 bg-[#10B981]/15 px-1.5 py-0.5 font-mono text-[7.5px] font-bold uppercase text-[#10B981]">
            {browserName} App
          </span>
        </div>

        <p className="font-mono text-[9px] leading-relaxed text-[#A39E93]">
          Google blocks login inside embedded Electron windows (&quot;This browser or app may not be secure&quot;). <strong className="text-[#F4F1EA]">{browserName} App mode</strong> uses your real signed-in Premium account — zero ads, full library &amp; history — while SignalDeck controls playback live via Windows SMTC.
        </p>

        <button
          type="button"
          onClick={() => onLaunch(lastUrl || quickLinks[0].url, title)}
          className="flex w-full items-center justify-center gap-2 border border-black px-3 py-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#FAF7F0] shadow-[0_2px_0_rgba(0,0,0,0.85)] transition hover:brightness-110"
          style={{ backgroundColor: isYtm ? '#C80028' : '#BF320B' }}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open Signed-In {isYtm ? 'YT Music' : 'YouTube'} in {browserName}
        </button>

        <div className="grid grid-cols-1 gap-1.5 pt-1">
          {quickLinks.map((lnk) => (
            <button
              key={lnk.url}
              type="button"
              onClick={() => onLaunch(lnk.url, lnk.label)}
              className="hw-key flex items-center justify-between px-2.5 py-2 font-mono text-[9px] font-semibold uppercase"
            >
              <span>{lnk.label}</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </button>
          ))}
        </div>
      </div>

      {activeMatches ? (
        <button
          type="button"
          onClick={onOpenTurntable}
          className="hw-well flex items-center justify-between gap-2 border-[#10B981]/50 p-3 text-left transition hover:border-[#10B981]"
        >
          <div className="min-w-0">
            <div className="font-mono text-[8px] font-bold uppercase tracking-[0.12em] text-[#10B981]">
              {smtcSession.isPlaying ? '● Live From ' + browserName : '❚❚ Paused In ' + browserName}
            </div>
            <div className="truncate font-mono text-[10.5px] font-semibold text-[#F4F1EA]">
              {smtcSession.title}
            </div>
            <div className="truncate font-mono text-[8.5px] text-[#8E897E]">
              {smtcSession.artist || smtcSession.platformLabel}
            </div>
          </div>
          <span className="shrink-0 font-mono text-[8.5px] font-bold uppercase text-[#10B981]">
            Turntable →
          </span>
        </button>
      ) : (
        <div className="border border-dashed border-[#2F2D29] bg-[#141412] p-3 font-mono text-[9px] leading-relaxed text-[#8E897E]">
          Once playback starts in <strong className="text-[#F4F1EA]">{browserName}</strong>, album art, seek bar, Play/Pause, Next &amp; Prev automatically sync to this footer, the <strong className="text-[#F4F1EA]">ON AIR</strong> turntable, and the floating widget.
        </div>
      )}

      <div className="hw-well flex flex-wrap items-center justify-between gap-2 p-2.5">
        <span className="font-mono text-[8.5px] text-[#8E897E]">
          Clicks in {isYtm ? 'Library & Find' : 'Feed & TV Radar'} open in {browserName}.
        </span>
        <div className="flex items-center gap-1.5">
          {isYtm && (
            <button
              type="button"
              onClick={onOpenLibraryOauth}
              className="hw-key px-2 py-1 font-mono text-[8px] font-bold uppercase text-[#10B981]"
            >
              OAuth Lists
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToDock}
            className="hw-key px-2 py-1 font-mono text-[8px] font-bold uppercase"
          >
            Use In-Dock
          </button>
        </div>
      </div>
    </div>
  );
});

const NowPlayingFooter = React.memo(function NowPlayingFooter({
  isPlayingAny,
  liveAccent,
  displayTitle,
  displaySub,
  muted,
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
          <div className="truncate font-mono text-[9px] text-[#9E988C]">
            {muted ? `MUTED · ${displaySub}` : displaySub}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" onClick={() => onTransport('prev')} className="hw-key flex h-7 w-7 items-center justify-center" title="Previous / Restart" aria-label="Previous track">
          <SkipBack className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => onTransport('playPause')}
          className="flex h-7 w-8 items-center justify-center border border-black text-[#0E0E0D]"
          style={{ backgroundColor: isPlayingAny ? liveAccent : '#FF4D1C' }}
          title={isPlayingAny ? 'Pause' : 'Play'}
          aria-label={isPlayingAny ? 'Pause' : 'Play'}
        >
          {isPlayingAny ? <Pause className="h-3 w-3 fill-current" /> : <Play className="ml-0.5 h-3 w-3 fill-current" />}
        </button>
        <button type="button" onClick={() => onTransport('next')} className="hw-key flex h-7 w-7 items-center justify-center" title="Next" aria-label="Next track">
          <SkipForward className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
});

const EMPTY_YTM_INFO = {
  title: '',
  artist: '',
  thumb: '',
  playing: false,
  isAd: false,
  positionSec: 0,
  durationSec: 0,
  canSeek: false,
  url: 'https://music.youtube.com/',
  canBack: false,
  canFwd: false,
  signedIn: null,
  loading: false,
  lightBg: false
};

const EMPTY_YT_INFO = {
  title: '',
  artist: '',
  thumb: '',
  playing: false,
  isAd: false,
  positionSec: 0,
  durationSec: 0,
  canSeek: false,
  isWatch: false,
  url: 'https://www.youtube.com/',
  canBack: false,
  canFwd: false,
  loading: false,
  lightBg: false
};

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
  const playbackTarget = !isMobile && mediaCfg.playbackTarget === 'browser' ? 'browser' : 'dock';
  const browserName = presets?.browserName || 'Brave';
  const useBrowser = playbackTarget === 'browser';

  // Local SMTC + merged deck media subscription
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
  const [renderedToast, setRenderedToast] = useState('');
  const { mounted: toastMounted, state: toastState } = useAnimatedPresence(Boolean(statusMsg), 190);
  const [muted, setMuted] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState(null);
  const [ytmError, setYtmError] = useState(null);
  const [ytError, setYtError] = useState(null);
  const toastTimerRef = useRef(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // Lazy-mount webviews on first visit (disabled in Brave App mode & Spotify Web Library disabled due to missing Widevine DRM)
  const [mountedViews, setMountedViews] = useState(() => ({
    ytmusic: !useBrowser && activeTab === 'ytmusic' && ytmMode === 'app',
    youtube: !useBrowser && activeTab === 'youtube' && ytMode === 'app'
  }));

  const [initialYtUrl, setInitialYtUrl] = useState(() => sanitizeSafeMediaUrl(mediaCfg.lastYoutubeUrl, 'https://www.youtube.com/'));
  const [initialYtmUrl, setInitialYtmUrl] = useState(() => sanitizeSafeMediaUrl(mediaCfg.lastYtMusicUrl, 'https://music.youtube.com/'));

  const ytmWvRef = useRef(null);
  const ytWvRef = useRef(null);
  const ytmReadyRef = useRef(false);
  const ytReadyRef = useRef(false);
  const ytmUrlRef = useRef(initialYtmUrl);
  const ytUrlRef = useRef(initialYtUrl);
  const queuedYtmUrlRef = useRef(null);
  const queuedYtUrlRef = useRef(null);
  const pollYtmRef = useRef(() => {});
  const pollYtRef = useRef(() => {});
  const lastReportSigRef = useRef('');
  const lastReportAtRef = useRef(0);
  const lastReportPosRef = useRef(-1);

  const [ytmInfo, setYtmInfo] = useState(() => ({ ...EMPTY_YTM_INFO, url: initialYtmUrl }));
  const [ytInfo, setYtInfo] = useState(() => ({ ...EMPTY_YT_INFO, url: initialYtUrl }));

  const ytmInfoRef = useRef(ytmInfo);
  const ytInfoRef = useRef(ytInfo);
  ytmInfoRef.current = ytmInfo;
  ytInfoRef.current = ytInfo;
  ytmUrlRef.current = ytmInfo.url;
  ytUrlRef.current = ytInfo.url;

  const ytmVisible = !collapsed && !useBrowser && activeTab === 'ytmusic' && ytmMode === 'app';
  const ytVisible = !collapsed && !useBrowser && activeTab === 'youtube' && ytMode === 'app';

  // Ensure active webview is mounted (and immediately reclaim embedded webviews when switching to Brave App mode)
  useEffect(() => {
    if (useBrowser) {
      setMountedViews((prev) => (prev.ytmusic || prev.youtube ? { ytmusic: false, youtube: false } : prev));
      setYtmInfo((p) => (p.title || p.playing ? { ...EMPTY_YTM_INFO, url: p.url } : p));
      setYtInfo((p) => (p.title || p.playing ? { ...EMPTY_YT_INFO, url: p.url } : p));
      return;
    }
    setMountedViews((prev) => {
      const nextYtm = prev.ytmusic || (activeTab === 'ytmusic' && ytmMode === 'app');
      const nextYt = prev.youtube || (activeTab === 'youtube' && ytMode === 'app');
      if (nextYtm === prev.ytmusic && nextYt === prev.youtube) return prev;
      return { ytmusic: nextYtm, youtube: nextYt };
    });
  }, [useBrowser, activeTab, ytmMode, ytMode]);

  // Idle reclamation for hidden, non-playing webviews (saves 250-450 MB per unused webview!)
  useEffect(() => {
    if (!mountedViews.ytmusic || ytmVisible || ytmInfo.playing) return;
    const t = setTimeout(() => {
      const nextUrl = sanitizeSafeMediaUrl(ytmUrlRef.current, 'https://music.youtube.com/');
      setInitialYtmUrl(nextUrl);
      setMountedViews((p) => (p.ytmusic ? { ...p, ytmusic: false } : p));
    }, IDLE_UNLOAD_MS);
    return () => clearTimeout(t);
  }, [mountedViews.ytmusic, ytmVisible, ytmInfo.playing]);

  useEffect(() => {
    if (!mountedViews.youtube || ytVisible || ytInfo.playing) return;
    const t = setTimeout(() => {
      const nextUrl = sanitizeSafeMediaUrl(ytUrlRef.current, 'https://www.youtube.com/');
      setInitialYtUrl(nextUrl);
      setMountedViews((p) => (p.youtube ? { ...p, youtube: false } : p));
    }, IDLE_UNLOAD_MS);
    return () => clearTimeout(t);
  }, [mountedViews.youtube, ytVisible, ytInfo.playing]);

  const flash = useCallback((msg) => {
    setRenderedToast(msg);
    setStatusMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setStatusMsg((cur) => (cur === msg ? '' : cur)), 2400);
  }, []);

  useEffect(() => () => toastTimerRef.current && clearTimeout(toastTimerRef.current), []);

  useEffect(() => {
    window.signalDeck?.getCleanUserAgent?.().then((ua) => ua && setChromeUA(ua)).catch(() => {});
    window.signalDeck?.getGoogleAuthStatus?.().then((st) => st && setGoogleAuth(st)).catch(() => {});
  }, []);

  const [showPremiumPrompt, setShowPremiumPrompt] = useState(false);

  useEffect(() => {
    const u1 = window.signalDeck?.onGoogleAuthUpdated?.((st) => st && setGoogleAuth(st));
    const u2 = window.signalDeck?.onGoogleLoginHelp?.(() => {
      setShowPremiumPrompt(true);
      if (activeTab === 'youtube') setShowYtLoginNotice(true);
      flash(`Google blocks embedded login — switch to ${browserName} App for Premium`);
    });
    return () => {
      if (typeof u1 === 'function') u1();
      if (typeof u2 === 'function') u2();
    };
  }, [activeTab, browserName, flash]);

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
      }
    });
    return () => typeof unsub === 'function' && unsub();
  }, [flash]);

  const pauseOtherDeck = useCallback((playingDeck) => {
    if (playingDeck === 'ytmusic' && ytWvRef.current && ytReadyRef.current && ytInfoRef.current.playing) {
      ytmExec(ytWvRef.current, buildDeckActionJs('youtube', 'pause'));
      setYtInfo((p) => (p.playing ? { ...p, playing: false } : p));
    } else if (playingDeck === 'youtube' && ytmWvRef.current && ytmReadyRef.current && ytmInfoRef.current.playing) {
      ytmExec(ytmWvRef.current, buildDeckActionJs('ytmusic', 'pause'));
      setYtmInfo((p) => (p.playing ? { ...p, playing: false } : p));
    }
  }, []);

  const launchInBrowser = useCallback(
    (platform, url, label) => {
      const safeUrl = url || (platform === 'youtube' ? 'https://www.youtube.com/' : 'https://music.youtube.com/');
      window.signalDeck?.launchMediaApp?.(platform, safeUrl, 'app');
      flash(`Opened ${label || (platform === 'youtube' ? 'YouTube' : 'YT Music')} in ${browserName}`);
    },
    [browserName, flash]
  );

  const loadIntoYt = useCallback(
    (url, label) => {
      if (!url) return;
      if (useBrowser) {
        launchInBrowser('youtube', url, label || 'YouTube');
        return;
      }
      setYtError(null);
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
    [useBrowser, launchInBrowser, isMobile, mountedViews.youtube, onUpdateConfig, flash]
  );

  const loadIntoYtm = useCallback(
    (url, label) => {
      if (!url) return;
      if (useBrowser) {
        launchInBrowser('ytmusic', url, label || 'YT Music');
        return;
      }
      setYtmError(null);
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
    [useBrowser, launchInBrowser, isMobile, mountedViews.ytmusic, onUpdateConfig, flash]
  );

  // Handle video click sent from workspace TV / RADAR tab
  useEffect(() => {
    if (!pendingYoutubeUrl) return;
    loadIntoYt(pendingYoutubeUrl);
    onClearPendingYoutubeUrl?.();
  }, [pendingYoutubeUrl, loadIntoYt, onClearPendingYoutubeUrl]);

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
      setYtmError(null);
      try { wv.setAudioMuted(mutedRef.current); } catch {}
      try { wv.insertCSS?.(WEBVIEW_DARK_SCROLLBAR_CSS).catch?.(() => {}); } catch {}
      syncNav();
      if (queuedYtmUrlRef.current) {
        const nextUrl = queuedYtmUrlRef.current;
        queuedYtmUrlRef.current = null;
        try { wv.loadURL(nextUrl); } catch {}
      }
      setTimeout(() => pollYtmRef.current?.(), 300);
    };
    const onStart = () => setYtmInfo((p) => (p.loading ? p : { ...p, loading: true }));
    const onStop = () => {
      setYtmInfo((p) => (p.loading ? { ...p, loading: false } : p));
      syncNav();
    };
    const onPlay = () => {
      pauseOtherDeck('ytmusic');
      setYtmInfo((p) => (p.playing ? p : { ...p, playing: true }));
      setTimeout(() => pollYtmRef.current?.(), 250);
    };
    const onPause = () => {
      setYtmInfo((p) => (p.playing ? { ...p, playing: false } : p));
      setTimeout(() => pollYtmRef.current?.(), 150);
    };
    const onTitle = (e) => {
      const raw = String(e.title || '').replace(/\s*-\s*YouTube Music\s*$/i, '').trim();
      if (raw && raw.toLowerCase() !== 'youtube music') {
        setYtmInfo((p) => (p.title === raw ? p : { ...p, title: raw }));
      }
    };
    const onFailLoad = (e) => {
      if (!e || e.isMainFrame === false || e.errorCode === -3) return;
      setYtmError({ code: e.errorCode, desc: e.errorDescription || 'Page failed to load', url: e.validatedURL || ytmUrlRef.current });
      setYtmInfo((p) => ({ ...p, loading: false, playing: false }));
    };
    const onGone = () => {
      ytmReadyRef.current = false;
      setYtmError({ code: 'CRASH', desc: 'YouTube Music renderer stopped unexpectedly', url: ytmUrlRef.current });
      setYtmInfo((p) => ({ ...p, loading: false, playing: false }));
    };

    wv.addEventListener('dom-ready', onDomReady);
    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', syncNav);
    wv.addEventListener('did-navigate-in-page', syncNav);
    wv.addEventListener('media-started-playing', onPlay);
    wv.addEventListener('media-paused', onPause);
    wv.addEventListener('page-title-updated', onTitle);
    wv.addEventListener('did-fail-load', onFailLoad);
    wv.addEventListener('render-process-gone', onGone);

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
      wv.removeEventListener('did-fail-load', onFailLoad);
      wv.removeEventListener('render-process-gone', onGone);
    };
  }, [mountedViews.ytmusic, chromeUA, pauseOtherDeck]);

  // Locale-proof, ad-safe poll for YT Music <video> + metadata (0 polling when hidden & paused!)
  const shouldPollYtm = mountedViews.ytmusic && chromeUA && !ytmError && (ytmVisible || ytmInfo.playing);
  useEffect(() => {
    if (!shouldPollYtm) return;
    let timer = null;

    const runPoll = () => {
      const wv = ytmWvRef.current;
      if (!wv || !ytmReadyRef.current || !wv.executeJavaScript) return;
      if (document.hidden && !ytmInfoRef.current.playing) return;
      wv.executeJavaScript(YTM_PROBE_JS)
        .then((res) => {
          if (!res) return;
          if (res.playing && ytInfoRef.current.playing) pauseOtherDeck('ytmusic');
          setYtmInfo((prev) => {
            const title = res.t || prev.title;
            const artist = res.isAd ? 'Ad playing…' : (res.by || prev.artist);
            const thumb = res.img || prev.thumb;
            const playing = Boolean(res.playing);
            const isAd = Boolean(res.isAd);
            const positionSec = Number(res.ct) || 0;
            const durationSec = Number(res.dur) || 0;
            const canSeek = Boolean(res.canSeek);
            const signedIn = res.signedIn !== null ? res.signedIn : prev.signedIn;
            if (
              prev.title === title &&
              prev.artist === artist &&
              prev.thumb === thumb &&
              prev.playing === playing &&
              prev.isAd === isAd &&
              prev.canSeek === canSeek &&
              Math.round(prev.positionSec) === Math.round(positionSec) &&
              Math.round(prev.durationSec) === Math.round(durationSec) &&
              prev.signedIn === signedIn
            ) {
              return prev;
            }
            return { ...prev, title, artist, thumb, playing, isAd, positionSec, durationSec, canSeek, signedIn };
          });
        })
        .catch(() => {});
    };
    pollYtmRef.current = runPoll;

    const pollMs = ytmInfo.playing ? (ytmVisible || activeTab === 'live' ? 1500 : 3500) : 9000;
    runPoll();
    timer = setInterval(runPoll, pollMs);
    return () => {
      clearInterval(timer);
      pollYtmRef.current = () => {};
    };
  }, [shouldPollYtm, ytmInfo.playing, ytmVisible, activeTab, pauseOtherDeck]);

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
      setYtError(null);
      try { wv.setAudioMuted(mutedRef.current); } catch {}
      try { wv.insertCSS?.(WEBVIEW_DARK_SCROLLBAR_CSS).catch?.(() => {}); } catch {}
      syncNav();
      if (queuedYtUrlRef.current) {
        const nextUrl = queuedYtUrlRef.current;
        queuedYtUrlRef.current = null;
        try { wv.loadURL(nextUrl); } catch {}
      }
      setTimeout(() => pollYtRef.current?.(), 300);
    };
    const onStart = () => setYtInfo((p) => (p.loading ? p : { ...p, loading: true }));
    const onStop = () => {
      setYtInfo((p) => (p.loading ? { ...p, loading: false } : p));
      syncNav();
    };
    const onPlay = () => {
      pauseOtherDeck('youtube');
      setYtInfo((p) => (p.playing ? p : { ...p, playing: true }));
      setTimeout(() => pollYtRef.current?.(), 250);
    };
    const onPause = () => {
      setYtInfo((p) => (p.playing ? { ...p, playing: false } : p));
      setTimeout(() => pollYtRef.current?.(), 150);
    };
    const onTitle = (e) => {
      const raw = String(e.title || '').replace(/\s*-\s*YouTube\s*$/i, '').replace(/^\(\d+\)\s*/, '').trim();
      if (raw && raw.toLowerCase() !== 'youtube') {
        setYtInfo((p) => (p.title === raw ? p : { ...p, title: raw }));
      }
    };
    const onFailLoad = (e) => {
      if (!e || e.isMainFrame === false || e.errorCode === -3) return;
      setYtError({ code: e.errorCode, desc: e.errorDescription || 'Page failed to load', url: e.validatedURL || ytUrlRef.current });
      setYtInfo((p) => ({ ...p, loading: false, playing: false }));
    };
    const onGone = () => {
      ytReadyRef.current = false;
      setYtError({ code: 'CRASH', desc: 'YouTube renderer stopped unexpectedly', url: ytUrlRef.current });
      setYtInfo((p) => ({ ...p, loading: false, playing: false }));
    };

    wv.addEventListener('dom-ready', onDomReady);
    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', syncNav);
    wv.addEventListener('did-navigate-in-page', syncNav);
    wv.addEventListener('media-started-playing', onPlay);
    wv.addEventListener('media-paused', onPause);
    wv.addEventListener('page-title-updated', onTitle);
    wv.addEventListener('did-fail-load', onFailLoad);
    wv.addEventListener('render-process-gone', onGone);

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
      wv.removeEventListener('did-fail-load', onFailLoad);
      wv.removeEventListener('render-process-gone', onGone);
    };
  }, [mountedViews.youtube, chromeUA, pauseOtherDeck]);

  // Adaptive poll for YouTube <video> + metadata (0 polling when hidden & paused!)
  const shouldPollYt = mountedViews.youtube && chromeUA && !ytError && (ytVisible || ytInfo.playing);
  useEffect(() => {
    if (!shouldPollYt) return;
    let timer = null;

    const runPoll = () => {
      const wv = ytWvRef.current;
      if (!wv || !ytReadyRef.current || !wv.executeJavaScript) return;
      if (document.hidden && !ytInfoRef.current.playing) return;
      wv.executeJavaScript(YT_PROBE_JS)
        .then((res) => {
          if (!res) return;
          if (res.playing && ytmInfoRef.current.playing) pauseOtherDeck('youtube');
          setYtInfo((prev) => {
            const title = res.isWatch ? (res.t || prev.title) : '';
            const artist = res.isWatch ? (res.isAd ? 'Ad playing…' : (res.by || prev.artist)) : '';
            const thumb = res.isWatch ? (res.img || prev.thumb) : '';
            const playing = Boolean(res.playing);
            const isAd = Boolean(res.isAd);
            const isWatch = Boolean(res.isWatch);
            const positionSec = Number(res.ct) || 0;
            const durationSec = Number(res.dur) || 0;
            const canSeek = Boolean(res.canSeek);
            if (
              prev.title === title &&
              prev.artist === artist &&
              prev.thumb === thumb &&
              prev.playing === playing &&
              prev.isAd === isAd &&
              prev.isWatch === isWatch &&
              prev.canSeek === canSeek &&
              Math.round(prev.positionSec) === Math.round(positionSec) &&
              Math.round(prev.durationSec) === Math.round(durationSec)
            ) {
              return prev;
            }
            return { ...prev, title, artist, thumb, playing, isAd, isWatch, positionSec, durationSec, canSeek };
          });
        })
        .catch(() => {});
    };
    pollYtRef.current = runPoll;

    const pollMs = ytInfo.playing ? (ytVisible || activeTab === 'live' ? 1500 : 3500) : 9000;
    runPoll();
    timer = setInterval(runPoll, pollMs);
    return () => {
      clearInterval(timer);
      pollYtRef.current = () => {};
    };
  }, [shouldPollYt, ytInfo.playing, ytVisible, activeTab, pauseOtherDeck]);

  // Apply mute state to all mounted webviews
  useEffect(() => {
    [ytmWvRef.current, ytWvRef.current].forEach((wv) => {
      if (wv && typeof wv.setAudioMuted === 'function') {
        try { wv.setAudioMuted(muted); } catch {}
      }
    });
  }, [muted, mountedViews, chromeUA]);

  // Report internal deck playback state to main process so FloatingMediaWidget & Tray stay in live sync
  useEffect(() => {
    const api = window.signalDeck;
    if (!api?.reportDeckState) return;
    const sessions = [];
    if (ytmInfo.title || ytmInfo.playing) {
      sessions.push({
        deck: 'ytmusic',
        title: ytmInfo.title || 'YouTube Music',
        artist: ytmInfo.artist || 'YouTube Music',
        thumb: ytmInfo.thumb || '',
        isPlaying: Boolean(ytmInfo.playing),
        isAd: Boolean(ytmInfo.isAd),
        positionSec: Number(ytmInfo.positionSec) || 0,
        durationSec: Number(ytmInfo.durationSec) || 0,
        canSeek: Boolean(ytmInfo.canSeek)
      });
    }
    if (ytInfo.title || ytInfo.playing) {
      sessions.push({
        deck: 'youtube',
        title: ytInfo.title || 'YouTube',
        artist: ytInfo.artist || 'YouTube',
        thumb: ytInfo.thumb || '',
        isPlaying: Boolean(ytInfo.playing),
        isAd: Boolean(ytInfo.isAd),
        positionSec: Number(ytInfo.positionSec) || 0,
        durationSec: Number(ytInfo.durationSec) || 0,
        canSeek: Boolean(ytInfo.canSeek)
      });
    }
    const sig = sessions.map((s) => `${s.deck}|${s.isPlaying}|${s.title}|${s.artist}|${s.isAd}|${s.thumb}|${Math.round(s.durationSec)}`).join(';;');
    const primary = sessions.find((s) => s.isPlaying) || sessions[0] || null;
    const pos = Math.round(primary?.positionSec || 0);
    const now = Date.now();
    const structChanged = sig !== lastReportSigRef.current;
    const expectedPos = primary?.isPlaying ? lastReportPosRef.current + (now - lastReportAtRef.current) / 1000 : lastReportPosRef.current;
    const jumped = primary && (lastReportPosRef.current < 0 || Math.abs(pos - expectedPos) > 3);
    const heartbeat = Boolean(primary?.isPlaying) && now - lastReportAtRef.current >= 5000;

    if (structChanged || jumped || heartbeat) {
      lastReportSigRef.current = sig;
      lastReportAtRef.current = now;
      lastReportPosRef.current = pos;
      api.reportDeckState({ sessions, positionOnly: !structChanged });
    }
  }, [
    ytmInfo.title, ytmInfo.artist, ytmInfo.thumb, ytmInfo.playing, ytmInfo.isAd, ytmInfo.positionSec, ytmInfo.durationSec, ytmInfo.canSeek,
    ytInfo.title, ytInfo.artist, ytInfo.thumb, ytInfo.playing, ytInfo.isAd, ytInfo.positionSec, ytInfo.durationSec, ytInfo.canSeek
  ]);

  const sendDeckAction = useCallback((deck, action, value) => {
    if (deck === 'ytmusic' && ytmWvRef.current && ytmReadyRef.current) {
      const code = buildDeckActionJs('ytmusic', action, value);
      if (code) ytmExec(ytmWvRef.current, code);
      if (action === 'playPause') setYtmInfo((p) => ({ ...p, playing: !p.playing }));
      if (action === 'pause') setYtmInfo((p) => ({ ...p, playing: false }));
      if (action === 'seek') setYtmInfo((p) => ({ ...p, positionSec: Number(value) || 0 }));
      setTimeout(() => pollYtmRef.current?.(), 180);
      return true;
    }
    if (deck === 'youtube' && ytWvRef.current && ytReadyRef.current) {
      const code = buildDeckActionJs('youtube', action, value);
      if (code) ytmExec(ytWvRef.current, code);
      if (action === 'playPause') setYtInfo((p) => ({ ...p, playing: !p.playing }));
      if (action === 'pause') setYtInfo((p) => ({ ...p, playing: false }));
      if (action === 'seek') setYtInfo((p) => ({ ...p, positionSec: Number(value) || 0 }));
      setTimeout(() => pollYtRef.current?.(), 180);
      return true;
    }
    window.signalDeck?.mediaControl?.(action, value);
    return true;
  }, []);

  // Listen to commands dispatched from FloatingMediaWidget or System Tray for internal decks
  useEffect(() => {
    const unsub = window.signalDeck?.onDeckCommand?.(({ deck, action, value }) => {
      sendDeckAction(deck, action, value);
    });
    return () => typeof unsub === 'function' && unsub();
  }, [sendDeckAction]);

  // Apply explicit session selection in main (for deck: sources keep ON AIR view synced)
  const smtcSession = useMemo(() => {
    if (selectedSourceId && !selectedSourceId.startsWith('deck:')) {
      const picked = (mediaState?.sessions || []).find((s) => s.id === selectedSourceId);
      if (picked) return picked;
    }
    const active = mediaState?.activeSession;
    if (active && !String(active.id || '').startsWith('deck:')) return active;
    return (mediaState?.sessions || []).find((s) => !String(s.id || '').startsWith('deck:')) || null;
  }, [mediaState, selectedSourceId]);

  const externalSessions = useMemo(
    () => (mediaState?.sessions || []).filter((s) => !String(s.id || '').startsWith('deck:')),
    [mediaState?.sessions]
  );

  // Unified Active Deck selector (single source of truth for Footer, ON AIR, and Transport)
  const activeDeck = useMemo(() => {
    if (selectedSourceId === 'deck:ytmusic' && (ytmInfo.title || ytmInfo.playing)) return 'ytmusic';
    if (selectedSourceId === 'deck:youtube' && (ytInfo.title || ytInfo.playing)) return 'youtube';
    if (selectedSourceId && !selectedSourceId.startsWith('deck:') && externalSessions.some((s) => s.id === selectedSourceId)) return 'smtc';
    if (activeTab === 'youtube' && ytInfo.playing) return 'youtube';
    if (activeTab === 'ytmusic' && ytmInfo.playing) return 'ytmusic';
    if (ytmInfo.playing) return 'ytmusic';
    if (ytInfo.playing) return 'youtube';
    if (smtcSession?.isPlaying) return 'smtc';
    if (activeTab === 'youtube' && ytInfo.isWatch && ytReadyRef.current) return 'youtube';
    if (activeTab === 'ytmusic' && (ytmInfo.title || ytmReadyRef.current)) return 'ytmusic';
    if (ytmInfo.title) return 'ytmusic';
    if (ytInfo.title) return 'youtube';
    if (smtcSession) return 'smtc';
    return null;
  }, [selectedSourceId, externalSessions, activeTab, ytmInfo.playing, ytmInfo.title, ytInfo.playing, ytInfo.isWatch, ytInfo.title, smtcSession]);

  const activeDeckSession = useMemo(() => {
    if (activeDeck === 'ytmusic') {
      return {
        id: 'deck:ytmusic',
        deck: 'ytmusic',
        platform: 'ytmusic',
        platformShort: 'YT MUSIC',
        platformLabel: 'YouTube Music',
        platformColor: '#FF0033',
        title: ytmInfo.title || 'YouTube Music',
        artist: ytmInfo.isAd ? 'Ad playing…' : (ytmInfo.artist || 'YouTube Music'),
        thumb: ytmInfo.thumb,
        isPlaying: ytmInfo.playing,
        positionSec: ytmInfo.positionSec,
        durationSec: ytmInfo.durationSec,
        canSeek: ytmInfo.canSeek
      };
    }
    if (activeDeck === 'youtube') {
      return {
        id: 'deck:youtube',
        deck: 'youtube',
        platform: 'youtube',
        platformShort: 'YOUTUBE',
        platformLabel: 'YouTube',
        platformColor: '#FF4D1C',
        title: ytInfo.title || 'YouTube',
        artist: ytInfo.isAd ? 'Ad playing…' : (ytInfo.artist || 'YouTube'),
        thumb: ytInfo.thumb,
        isPlaying: ytInfo.playing,
        positionSec: ytInfo.positionSec,
        durationSec: ytInfo.durationSec,
        canSeek: ytInfo.canSeek
      };
    }
    if (activeDeck === 'smtc' && smtcSession) {
      return {
        ...smtcSession,
        deck: 'smtc',
        thumb: smtcSession.thumbnailDataUrl || null
      };
    }
    return null;
  }, [activeDeck, ytmInfo, ytInfo, smtcSession]);

  const allSourceSessions = useMemo(() => {
    const out = [];
    if (ytmInfo.title || ytmInfo.playing) {
      out.push({ id: 'deck:ytmusic', deck: 'ytmusic', platform: 'ytmusic', platformShort: 'YT MUSIC', platformColor: '#FF0033', title: ytmInfo.title || 'YouTube Music' });
    }
    if (ytInfo.title || ytInfo.playing) {
      out.push({ id: 'deck:youtube', deck: 'youtube', platform: 'youtube', platformShort: 'YOUTUBE', platformColor: '#FF4D1C', title: ytInfo.title || 'YouTube' });
    }
    return [...out, ...externalSessions];
  }, [ytmInfo.title, ytmInfo.playing, ytInfo.title, ytInfo.playing, externalSessions]);

  const isPlayingAny = Boolean(activeDeckSession?.isPlaying);
  const liveAccent = activeDeckSession?.platformColor || '#FF4D1C';

  const sendTransport = useCallback(
    (action, value) => {
      if (activeDeck === 'ytmusic' || activeDeck === 'youtube') {
        sendDeckAction(activeDeck, action, value);
        return;
      }
      window.signalDeck?.mediaControl?.(action, value);
    },
    [activeDeck, sendDeckAction]
  );

  const switchTab = useCallback(
    (tabId) => {
      if (tabId === 'ytmusic' || tabId === 'youtube') setSelectedSourceId(null);
      onUpdateConfig?.({ media: { activeTab: tabId, collapsed: false } });
    },
    [onUpdateConfig]
  );

  const flipDockSide = useCallback(() => {
    onUpdateConfig?.({ media: { dockSide: dockSide === 'right' ? 'left' : 'right' } });
    flash(`Player shifted to ${dockSide === 'right' ? 'left' : 'right'}`);
  }, [dockSide, flash, onUpdateConfig]);

  const navWv = (action) => {
    const isYt = activeTab === 'youtube';
    const wv = isYt ? ytWvRef.current : ytmWvRef.current;
    if (action === 'home') {
      if (isYt) loadIntoYt('https://www.youtube.com/', 'YouTube Home');
      else loadIntoYtm('https://music.youtube.com/', 'YT Music Home');
      return;
    }
    if (!wv) return;
    try {
      if (isYt) setYtError(null);
      else setYtmError(null);
      if (action === 'back' && wv.canGoBack?.()) wv.goBack();
      if (action === 'fwd' && wv.canGoForward?.()) wv.goForward();
      if (action === 'reload') wv.reload();
    } catch {}
  };

  const openGoogleSignIn = useCallback(() => {
    onUpdateConfig?.({ media: { activeTab: 'ytmusic', ytmMode: 'library', collapsed: false } });
    setOauthFormSignal((n) => n + 1);
  }, [onUpdateConfig]);

  const dismissYtLoginNotice = useCallback(() => setShowYtLoginNotice(false), []);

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
    const primaryUrl = activeTab === 'ytmusic' ? ytmInfo.url : ytInfo.url;
    let targetKind = activeTab === 'ytmusic' ? 'ytmusic' : 'youtube';
    let parsed = extractVideoAndList(primaryUrl);
    if (!parsed.videoId && !parsed.listId) {
      const otherUrl = activeTab === 'ytmusic' ? ytInfo.url : ytmInfo.url;
      parsed = extractVideoAndList(otherUrl);
      targetKind = activeTab === 'ytmusic' ? 'youtube' : 'ytmusic';
    }
    if (!parsed.videoId && !parsed.listId) {
      flash('Play or open a video/playlist first to pop out PiP');
      return;
    }
    // Pause the matching docked webview so audio doesn't play twice
    if (targetKind === 'ytmusic' && ytmInfo.playing) sendDeckAction('ytmusic', 'pause');
    if (targetKind === 'youtube' && ytInfo.playing) sendDeckAction('youtube', 'pause');

    window.signalDeck?.openMediaPopout?.({
      kind: targetKind,
      videoId: parsed.videoId,
      listId: parsed.listId,
      title: (targetKind === 'ytmusic' ? ytmInfo.title : ytInfo.title) || 'SignalDeck PiP'
    });
    flash('Opened floating PiP Theater');
  };

  const activeTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];
  const displayTitle = activeDeckSession?.title || 'Ready to play';
  const displaySub = activeDeckSession
    ? (activeDeckSession.artist || activeDeckSession.platformLabel)
    : (ytmInfo.signedIn === false ? 'Library or Discover — zero login' : 'YouTube Music · YouTube · Spotify');

  const canGoBack = activeTab === 'youtube' ? ytInfo.canBack : ytmInfo.canBack;
  const canGoFwd = activeTab === 'youtube' ? ytInfo.canFwd : ytmInfo.canFwd;
  const isLoading = activeTab === 'youtube' ? ytInfo.loading : ytmInfo.loading;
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
              aria-label="Expand Player Dock"
            >
              {dockSide === 'right' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => sendTransport('playPause')}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#3B3833] text-[#FAF7F0] shadow"
              style={{ backgroundColor: isPlayingAny ? liveAccent : '#23211E' }}
              title={isPlayingAny ? 'Pause' : 'Play'}
              aria-label={isPlayingAny ? 'Pause' : 'Play'}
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
                  aria-label={`Open ${t.label}`}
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
              aria-label={muted ? 'Unmute Player' : 'Mute Player'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-[#FF4D1C]" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={flipDockSide}
              className="hw-key flex h-8 w-8 items-center justify-center"
              title={`Shift player to ${dockSide === 'right' ? 'Left' : 'Right'}`}
              aria-label={`Shift player to ${dockSide === 'right' ? 'Left' : 'Right'}`}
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
                    aria-pressed={active}
                    onClick={() => switchTab(t.id)}
                    className="sd-dock-tab flex h-8 shrink-0 items-center gap-1.5 px-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.06em]"
                    style={
                      active
                        ? { backgroundColor: t.color, color: '#0E0E0D', border: `1px solid ${t.color}` }
                        : { backgroundColor: '#1B1A18', color: '#B5B0A5', border: '1px solid #35322E' }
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
                  <button type="button" onClick={() => setMuted((m) => !m)} className="hw-key flex h-6 w-6 items-center justify-center" title={muted ? 'Unmute' : 'Mute'} aria-label={muted ? 'Unmute' : 'Mute'}>
                    {muted ? <VolumeX className="h-3 w-3 text-[#FF4D1C]" /> : <Volume2 className="h-3 w-3" />}
                  </button>
                  <button type="button" onClick={flipDockSide} className="hw-key hidden h-6 w-6 items-center justify-center min-[901px]:flex" title={`Move player to ${dockSide === 'right' ? 'LEFT' : 'RIGHT'}`} aria-label={`Move player to ${dockSide === 'right' ? 'LEFT' : 'RIGHT'}`}>
                    {dockSide === 'right' ? <PanelLeft className="h-3 w-3" /> : <PanelRight className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig?.({ media: { expanded: !expanded } })}
                    className={`hw-key hidden h-6 w-6 items-center justify-center min-[901px]:flex ${expanded ? '!border-[#FF4D1C] !text-[#FF4D1C]' : ''}`}
                    title={expanded ? 'Standard dock width' : 'Theater wide mode'}
                    aria-label={expanded ? 'Standard dock width' : 'Theater wide mode'}
                  >
                    {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                  </button>
                  <button type="button" onClick={() => onUpdateConfig?.({ media: { collapsed: true } })} className="hw-key hidden h-6 w-6 items-center justify-center min-[901px]:flex" title="Collapse to slim rail (audio keeps playing)" aria-label="Collapse player dock">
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
                  {!isMobile && !useBrowser && ytmMode === 'app' && (
                    <>
                      <button type="button" disabled={!canGoBack} onClick={() => navWv('back')} className="hw-key p-1 disabled:opacity-30" title="Back" aria-label="Back"><ArrowLeft className="h-3 w-3" /></button>
                      <button type="button" disabled={!canGoFwd} onClick={() => navWv('fwd')} className="hw-key p-1 disabled:opacity-30" title="Forward" aria-label="Forward"><ArrowRight className="h-3 w-3" /></button>
                      <button type="button" onClick={() => navWv('reload')} className="hw-key p-1" title="Reload" aria-label="Reload"><RotateCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} /></button>
                      <button
                        type="button"
                        onClick={() => navWv('home')}
                        className="hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase"
                        title="YouTube Music Home"
                        aria-label="YouTube Music Home"
                      >
                        <Home className="h-2.5 w-2.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-pressed={ytmMode === 'library'}
                    onClick={() => onUpdateConfig?.({ media: { ytmMode: 'library' } })}
                    className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase ${
                      ytmMode === 'library' ? '!border-[#FF0033] !bg-[#FF0033]/20 !text-[#FAF7F0]' : 'text-[#F4F1EA]'
                    }`}
                    title="My Playlists, Imported Links & Google Sync"
                  >
                    <ListMusic className="h-2.5 w-2.5 text-[#FF0033]" />
                    <span>Library{allLibraryPlaylists.length ? ` (${allLibraryPlaylists.length})` : ''}</span>
                    {googleAuth.connected && <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />}
                  </button>
                  <button
                    type="button"
                    aria-pressed={ytmMode === 'app'}
                    onClick={() => onUpdateConfig?.({ media: { ytmMode: 'app' } })}
                    className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase ${
                      ytmMode === 'app' ? '!border-[#FF0033] !bg-[#FF0033]/20 !text-[#FAF7F0]' : ''
                    }`}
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
                    className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase ${ytmMode === 'discover' ? '!border-[#FF0033] !bg-[#FF0033]/20 !text-[#FAF7F0]' : ''}`}
                    title={ytmMode === 'discover' ? 'Back to live player' : 'Fast search & radio'}
                  >
                    {ytmMode === 'discover' ? <Library className="h-2.5 w-2.5" /> : <Compass className="h-2.5 w-2.5" />}
                    <span>{ytmMode === 'discover' ? 'App' : 'Find'}</span>
                  </button>
                  {!isMobile && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextTarget = useBrowser ? 'dock' : 'browser';
                        onUpdateConfig?.({ media: { playbackTarget: nextTarget } });
                        setShowPremiumPrompt(false);
                        flash(nextTarget === 'browser' ? `Premium mode: opens in ${browserName} App (ad-free)` : 'Switched to In-Dock player (no login)');
                      }}
                      className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8px] font-bold uppercase ${
                        useBrowser ? '!border-[#10B981] !bg-[#10B981]/20 !text-[#10B981]' : 'text-[#A39E93]'
                      }`}
                      title={useBrowser ? `Playing in signed-in ${browserName} App (click for In-Dock)` : `Switch to signed-in ${browserName} App for ad-free Premium`}
                    >
                      <LogIn className="h-2.5 w-2.5" />
                      <span>{useBrowser ? browserName : 'Sign In'}</span>
                    </button>
                  )}
                  {!isMobile && !useBrowser && (
                    <button type="button" onClick={openPopout} className="hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase text-[#FF4D6D]" title="Pop out floating PiP">
                      <PictureInPicture2 className="h-2.5 w-2.5" />
                      PiP
                    </button>
                  )}
                </div>
              </>
            )}

            {activeTab === 'youtube' && (
              <>
                <div className="flex min-w-0 items-center gap-1">
                  {!isMobile && !useBrowser && ytMode === 'app' && (
                    <>
                      <button type="button" disabled={!canGoBack} onClick={() => navWv('back')} className="hw-key p-1 disabled:opacity-30" title="Back" aria-label="Back"><ArrowLeft className="h-3 w-3" /></button>
                      <button type="button" disabled={!canGoFwd} onClick={() => navWv('fwd')} className="hw-key p-1 disabled:opacity-30" title="Forward" aria-label="Forward"><ArrowRight className="h-3 w-3" /></button>
                      <button type="button" onClick={() => navWv('reload')} className="hw-key p-1" title="Reload" aria-label="Reload"><RotateCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} /></button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-pressed={ytMode === 'feed'}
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
                    aria-pressed={ytMode === 'app'}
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
                    <button type="button" onClick={handleRefreshYtDockFeeds} disabled={ytFeedsRefreshing} className="hw-key p-1" title="Refresh subscription feed" aria-label="Refresh subscription feed">
                      <RefreshCw className={`h-3 w-3 ${ytFeedsRefreshing ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                  {!isMobile && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextTarget = useBrowser ? 'dock' : 'browser';
                        onUpdateConfig?.({ media: { playbackTarget: nextTarget } });
                        setShowYtLoginNotice(false);
                        setShowPremiumPrompt(false);
                        flash(nextTarget === 'browser' ? `Premium mode: opens in ${browserName} App (ad-free)` : 'Switched to In-Dock player (no login)');
                      }}
                      className={`hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8px] font-bold uppercase ${
                        useBrowser ? '!border-[#10B981] !bg-[#10B981]/20 !text-[#10B981]' : 'text-[#A39E93]'
                      }`}
                      title={useBrowser ? `Playing in signed-in ${browserName} App (click for In-Dock)` : `Switch to signed-in ${browserName} App for ad-free Premium`}
                    >
                      <LogIn className="h-2.5 w-2.5" />
                      <span>{useBrowser ? browserName : 'Sign In'}</span>
                    </button>
                  )}
                  {!isMobile && !useBrowser && (
                    <button type="button" onClick={openPopout} className="hw-key flex items-center gap-1 px-1.5 py-1 font-mono text-[8.5px] font-bold uppercase text-[#FF4D1C]" title="Pop out floating PiP">
                      <PictureInPicture2 className="h-2.5 w-2.5" />
                      PiP
                    </button>
                  )}
                </div>
              </>
            )}

            {activeTab === 'spotify' && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="border border-[#1DB954] bg-[#1DB954]/15 px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#1DB954]">
                    Focus Crate · Previews
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.launchMediaApp?.('spotify', 'spotify:', 'app')}
                    className="hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#1DB954]"
                    title="Open Spotify Desktop app for full-track playback"
                  >
                    <ExternalLink className="h-2.5 w-2.5" />
                    App
                  </button>
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.openExternal?.('https://open.spotify.com/')}
                    className="hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] uppercase"
                    title="Open Spotify Web Player in your browser (full DRM playback)"
                  >
                    Web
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

          {toastMounted && (
            <div
              role="status"
              aria-live="polite"
              data-state={toastState}
              className="sd-toast border-t border-[#2B2926] bg-[#1E1C19] px-3 py-1 font-mono text-[9px] text-[#10B981]"
            >
              {renderedToast}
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
                    className="flex items-center gap-1.5 border border-[#C80028] bg-[#C80028] px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#FAF7F0] hover:brightness-110"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open YT Music
                  </button>
                </div>
              </div>
            ) : ytmError ? (
              <WebviewErrorOverlay
                label="YouTube Music"
                error={ytmError}
                onRetry={() => {
                  const target = sanitizeSafeMediaUrl(ytmError.url, 'https://music.youtube.com/');
                  setYtmError(null);
                  setInitialYtmUrl(target);
                  try { ytmWvRef.current?.loadURL?.(target); } catch {}
                }}
                onOpenExternal={() => window.signalDeck?.launchMediaApp?.('ytmusic', ytmError.url || 'https://music.youtube.com/', 'app')}
              />
            ) : (
              <>
                <CollapsePanel open={(ytmInfo.signedIn === false || showPremiumPrompt) && !ytmInfo.lightBg} exitDurationMs={230}>
                  <div className="flex shrink-0 flex-col gap-1.5 border-b border-[#3A1A20] bg-[#1A1113] px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[8.5px] leading-snug text-[#F4D6DC]">
                        {showPremiumPrompt
                          ? `Google blocks login inside embedded Electron windows. Use ${browserName} App mode for your signed-in Premium (ad-free) account — SignalDeck still controls playback.`
                          : `Signed out (no Premium). Use ${browserName} App mode for ad-free Premium playback.`}
                      </span>
                      {showPremiumPrompt && (
                        <button type="button" onClick={() => setShowPremiumPrompt(false)} className="shrink-0 text-[#A38A90] hover:text-white" aria-label="Dismiss sign-in notice">×</button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPremiumPrompt(false);
                          onUpdateConfig?.({ media: { playbackTarget: 'browser' } });
                          launchInBrowser('ytmusic', ytmInfo.url || 'https://music.youtube.com/', 'YT Music (Premium)');
                        }}
                        className="flex items-center gap-1 border border-[#10B981] bg-[#10B981] px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase text-[#0B0B0A] hover:brightness-110"
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        Use {browserName} (Premium)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPremiumPrompt(false);
                          onUpdateConfig?.({ media: { ytmMode: 'library' } });
                        }}
                        className="hw-key px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase"
                      >
                        My Library
                      </button>
                    </div>
                  </div>
                </CollapsePanel>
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

        {/* 1a) YOUTUBE MUSIC PREMIUM COMPANION (BRAVE APP MODE) */}
        {!collapsed && useBrowser && activeTab === 'ytmusic' && ytmMode === 'app' && (
          <PremiumCompanionCard
            platform="ytmusic"
            browserName={browserName}
            smtcSession={smtcSession}
            lastUrl={ytmInfo.url}
            onLaunch={(url, label) => launchInBrowser('ytmusic', url, label)}
            onSwitchToDock={() => onUpdateConfig?.({ media: { playbackTarget: 'dock' } })}
            onOpenLibraryOauth={openGoogleSignIn}
            onOpenTurntable={() => switchTab('live')}
          />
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
                    aria-pressed={ytMode === 'feed'}
                    onClick={() => onUpdateConfig?.({ media: { ytMode: 'feed' } })}
                    className="hw-key flex items-center gap-1.5 px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#FF4D1C]"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Feed &amp; Search
                  </button>
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.openExternal?.(initialYtUrl || 'https://www.youtube.com/')}
                    className="flex items-center gap-1.5 border border-[#BF320B] bg-[#BF320B] px-3 py-2 font-mono text-[9.5px] font-bold uppercase text-[#FAF7F0] hover:brightness-110"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open YouTube
                  </button>
                </div>
              </div>
            ) : ytError ? (
              <WebviewErrorOverlay
                label="YouTube"
                error={ytError}
                onRetry={() => {
                  const target = sanitizeSafeMediaUrl(ytError.url, 'https://www.youtube.com/');
                  setYtError(null);
                  setInitialYtUrl(target);
                  try { ytWvRef.current?.loadURL?.(target); } catch {}
                }}
                onOpenExternal={() => window.signalDeck?.launchMediaApp?.('youtube', ytError.url || 'https://www.youtube.com/', 'app')}
              />
            ) : (
              <>
                <CollapsePanel open={showYtLoginNotice} exitDurationMs={230}>
                  <div className="flex shrink-0 flex-col gap-2 border-b border-[#4A251B] bg-[#1C1311] px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-mono text-[9px] leading-snug text-[#F4D9D0]">
                        Google blocks interactive login inside <strong>all</strong> embedded desktop windows (both YouTube &amp; YouTube Music).
                        {googleAuth.connected ? ' Your Google account is already synced via OAuth in Library.' : ' Playback & search still work directly here without signing in.'}
                      </div>
                      <button type="button" onClick={dismissYtLoginNotice} className="shrink-0 text-[#9E8A84] hover:text-white" aria-label="Dismiss notice">
                        ×
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowYtLoginNotice(false);
                          onUpdateConfig?.({ media: { playbackTarget: 'browser' } });
                          launchInBrowser('youtube', ytInfo.url || 'https://www.youtube.com/feed/subscriptions', 'YouTube (Premium)');
                        }}
                        className="flex items-center gap-1 border border-[#10B981] bg-[#10B981] px-2 py-1 font-mono text-[8.5px] font-bold uppercase text-[#0B0B0A] hover:brightness-110"
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        Use {browserName} (Premium)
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
                        OAuth Lists
                      </button>
                    </div>
                  </div>
                </CollapsePanel>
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

        {/* 2c) YOUTUBE PREMIUM COMPANION (BRAVE APP MODE) */}
        {!collapsed && useBrowser && activeTab === 'youtube' && ytMode === 'app' && (
          <PremiumCompanionCard
            platform="youtube"
            browserName={browserName}
            smtcSession={smtcSession}
            lastUrl={ytInfo.url}
            onLaunch={(url, label) => launchInBrowser('youtube', url, label)}
            onSwitchToDock={() => onUpdateConfig?.({ media: { playbackTarget: 'dock' } })}
            onOpenLibraryOauth={openGoogleSignIn}
            onOpenTurntable={() => switchTab('live')}
          />
        )}

        {/* 3) SPOTIFY FOCUS CRATE (Embed Previews + Open in Spotify App/Web) */}
        {!collapsed && activeTab === 'spotify' && (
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

        {/* 4) ON AIR TURNTABLE */}
        {!collapsed && activeTab === 'live' && (
          <Suspense fallback={<div className="absolute inset-0 bg-[#111110]" />}>
            <OnAirTurntablePanel
              displayTitle={displayTitle}
              displaySub={displaySub}
              isPlayingAny={isPlayingAny}
              liveAccent={liveAccent}
              thumb={activeDeckSession?.thumb || null}
              activeDeckSession={activeDeckSession}
              allSourceSessions={allSourceSessions}
              onSelectSource={(s) => {
                setSelectedSourceId(s.id || null);
                window.signalDeck?.selectMediaSession?.(s.id);
              }}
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
          muted={muted}
          onTransport={sendTransport}
        />
      )}
    </aside>
  );
});

export default PlayerDock;
