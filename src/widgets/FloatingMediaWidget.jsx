import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ExternalLink,
  X,
  Disc3,
  Radio
} from 'lucide-react';
import {
  PlatformMark,
  formatTimeSec,
  buildCrossSearchUrls
} from '../components/ServiceBadges';
import { mergeMediaState } from '../components/player/mediaHelpers';
import MediaThumb from '../components/player/MediaThumb';

export default function FloatingMediaWidget() {
  const thumbCacheRef = useRef(new Map());
  const [mediaState, setMediaState] = useState(null);
  const [scrubSec, setScrubSec] = useState(null);
  const [livePos, setLivePos] = useState(0);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api) return;
    api.getMediaState?.().then((s) => s && setMediaState((prev) => mergeMediaState(prev, s, thumbCacheRef.current))).catch(() => {});
    const unsub = api.onMediaUpdated?.((s) => s && setMediaState((prev) => mergeMediaState(prev, s, thumbCacheRef.current)));
    return () => typeof unsub === 'function' && unsub();
  }, []);

  const session = mediaState?.activeSession || null;
  const sessions = mediaState?.sessions || [];
  const isPlaying = Boolean(session?.isPlaying);
  const accent = session?.platformColor || '#FF4D1C';

  // Smooth local 1s interpolation while playing
  useEffect(() => {
    setLivePos(Number(session?.positionSec) || 0);
  }, [session?.positionSec, session?.id, session?.title]);

  useEffect(() => {
    if (!isPlaying) return;
    let timer = null;
    const start = () => {
      if (timer || document.hidden) return;
      timer = setInterval(() => {
        setLivePos((p) => {
          const dur = Number(session?.durationSec) || 0;
          const next = p + 1;
          return dur > 0 ? Math.min(dur, next) : next;
        });
      }, 1000);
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
  }, [isPlaying, session?.durationSec]);

  const displayedPos = scrubSec !== null ? scrubSec : livePos;
  const duration = Number(session?.durationSec) || 0;

  const ctrl = useCallback((action, value) => {
    window.signalDeck?.mediaControl?.(action, value);
  }, []);

  const jump = buildCrossSearchUrls(session);
  const crossTarget =
    session?.platform === 'spotify'
      ? { label: 'YT MUSIC', url: jump.ytmusic, platform: 'ytmusic' }
      : { label: 'SPOTIFY', url: jump.spotify, platform: 'spotify' };

  return (
    <div className="h-screen w-screen bg-transparent p-1.5">
      <div className="floating-hw flex h-full w-full flex-col overflow-hidden">
        {/* Platform LED Top Accent */}
        <div
          className="h-[3px] w-full shrink-0 transition-colors duration-300"
          style={{ backgroundColor: session ? accent : '#35322E' }}
        />

        {/* Drag Header */}
        <div className="drag-region flex items-center justify-between border-b border-[#2A2825] px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${isPlaying ? 'animate-led-blink' : ''}`}
              style={{ backgroundColor: session ? accent : '#6E695F' }}
            />
            <span
              className="flex items-center gap-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em]"
              style={{ color: session ? accent : '#A39E93' }}
            >
              {session ? (
                <>
                  <PlatformMark platform={session.platform} className="h-3 w-3" />
                  {session.platformShort}
                </>
              ) : (
                <>
                  <Radio className="h-3 w-3" />
                  TP-1 // STANDBY
                </>
              )}
            </span>
            {sessions.length > 1 && (
              <div className="no-drag flex items-center gap-1 pl-1">
                {sessions.slice(0, 3).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => window.signalDeck?.selectMediaSession?.(s.id)}
                    className={`h-2 w-2 rounded-full transition ${
                      s.id === session?.id ? 'scale-125 ring-1 ring-white/60' : 'opacity-45 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: s.platformColor }}
                    title={`Switch to ${s.platformLabel}: ${s.title}`}
                    aria-label={`Switch to ${s.platformLabel}`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="no-drag flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('open-main')}
              className="p-1 text-[#8E897E] transition hover:text-[#F4F1EA]"
              title="Open SignalDeck"
              aria-label="Open SignalDeck"
            >
              <ExternalLink className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => window.signalDeck?.windowControl('close-widget')}
              className="p-1 text-[#8E897E] transition hover:text-[#FF4D1C]"
              title="Hide floating media deck"
              aria-label="Hide floating media deck"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Turntable + Track Telemetry */}
        <div className="flex flex-1 items-center gap-3 px-3 py-2.5">
          {/* Mini Vinyl Disc */}
          <div className="relative h-[68px] w-[68px] shrink-0">
            <div
              className={`vinyl-disc relative flex h-full w-full items-center justify-center rounded-full border border-[#3B3833] ${
                isPlaying ? 'vinyl-spinning' : 'vinyl-paused'
              }`}
              style={{
                background:
                  'repeating-radial-gradient(circle at center, #0e0e0d 0px, #0e0e0d 2.5px, #1c1b18 3.5px, #0f0f0e 5px)'
              }}
            >
              <div
                className="relative flex h-[34px] w-[34px] items-center justify-center overflow-hidden rounded-full border-2"
                style={{ borderColor: session ? accent : '#3A3731', backgroundColor: '#191816' }}
              >
                <MediaThumb
                  src={session?.thumbnailDataUrl}
                  width={34}
                  height={34}
                  className="h-full w-full object-cover"
                  fallbackClassName="flex h-full w-full items-center justify-center"
                  fallback={<Disc3 className="h-4 w-4 text-[#7A756B]" />}
                />
                <span className="absolute h-2 w-2 rounded-full border border-black/80 bg-[#F4F1EA]" />
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
            {session?.title ? (
              <div className="min-w-0">
                <div className="truncate font-sans text-[13px] font-bold leading-tight text-[#F4F1EA]">
                  {session.title}
                </div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-[#A39E93]">
                  {session.artist || session.album || session.platformLabel}
                </div>
              </div>
            ) : (
              <div>
                <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#B5B0A5]">
                  No Active Session
                </div>
                <div className="mt-0.5 flex gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.launchMediaApp?.('spotify', 'spotify:', 'app')}
                    className="hw-key px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[#1DB954]"
                  >
                    Spotify
                  </button>
                  <button
                    type="button"
                    onClick={() => window.signalDeck?.launchMediaApp?.('ytmusic', 'https://music.youtube.com/', 'app')}
                    className="hw-key px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[#FF4D6D]"
                  >
                    YT Music
                  </button>
                </div>
              </div>
            )}

            {/* Transport Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => ctrl('prev')}
                  disabled={!session}
                  className="hw-key flex h-7 w-7 items-center justify-center disabled:opacity-35"
                  title="Previous track"
                  aria-label="Previous track"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => ctrl('playPause')}
                  disabled={!session}
                  className="flex h-7 w-9 items-center justify-center border border-black/80 text-[#0E0E0D] shadow-[0_2px_0_rgba(0,0,0,0.8)] transition active:translate-y-[1px] disabled:opacity-35"
                  style={{ backgroundColor: session ? accent : '#4A463F' }}
                  title={isPlaying ? 'Pause' : 'Play'}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                </button>
                <button
                  type="button"
                  onClick={() => ctrl('next')}
                  disabled={!session}
                  className="hw-key flex h-7 w-7 items-center justify-center disabled:opacity-35"
                  title="Next track"
                  aria-label="Next track"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>

              {session?.title && (
                <button
                  type="button"
                  onClick={() => window.signalDeck?.launchMediaApp?.(crossTarget.platform, crossTarget.url, 'app')}
                  className="hw-key flex items-center gap-1 px-2 py-1 font-mono text-[8.5px] font-bold uppercase tracking-[0.08em]"
                  title={`Open on ${crossTarget.label}`}
                >
                  <PlatformMark platform={crossTarget.platform} className="h-2.5 w-2.5" />
                  {crossTarget.label}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Scrubber */}
        <div className="border-t border-[#23211E] bg-[#0E0E0D] px-3 py-1.5">
          <div className="flex items-center gap-2">
            <span className="w-8 font-mono text-[8.5px] tabular-nums text-[#8E897E]">
              {formatTimeSec(displayedPos)}
            </span>
            <input
              type="range"
              min={0}
              max={duration > 0 ? Math.max(1, Math.round(duration)) : 100}
              step={1}
              value={duration > 0 ? Math.min(Math.round(duration), Math.max(0, Math.round(displayedPos))) : 0}
              disabled={!session || duration <= 0 || !session.canSeek}
              aria-label="Track progress"
              aria-valuetext={`${formatTimeSec(displayedPos)} of ${duration > 0 ? formatTimeSec(duration) : 'live stream'}`}
              onChange={(e) => setScrubSec(Number(e.target.value))}
              onPointerUp={(e) => {
                const v = Number(e.currentTarget.value);
                setScrubSec(null);
                if (session?.canSeek) {
                  setLivePos(v);
                  ctrl('seek', v);
                }
              }}
              onKeyUp={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
                  const v = Number(e.currentTarget.value);
                  setScrubSec(null);
                  if (session?.canSeek) {
                    setLivePos(v);
                    ctrl('seek', v);
                  }
                }
              }}
              className="sd-range flex-1"
              style={{
                '--attr-min': 0,
                '--attr-max': duration > 0 ? Math.max(1, Math.round(duration)) : 100,
                '--control-value': duration > 0 ? Math.min(Math.round(duration), Math.max(0, Math.round(displayedPos))) : 0,
                '--slider-fill-color': accent
              }}
            />
            <span className="w-8 text-right font-mono text-[8.5px] tabular-nums text-[#8E897E]">
              {duration > 0 ? formatTimeSec(duration) : 'LIVE'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
