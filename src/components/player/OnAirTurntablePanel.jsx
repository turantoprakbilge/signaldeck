import React, { useEffect, useState } from 'react';
import { Disc3, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { PlatformMark, SpotifyMark, YouTubeMark, YouTubeMusicMark, formatTimeSec } from '../ServiceBadges';
import MediaThumb from './MediaThumb';

const StereoVuMeter = React.memo(function StereoVuMeter({ playing, accent }) {
  const bars = 12;
  return (
    <div className="flex flex-col gap-1" aria-hidden="true">
      {['L', 'R'].map((ch, rowIdx) => (
        <div key={ch} className="flex items-center gap-1.5">
          <span className="w-2.5 font-mono text-[8px] font-bold text-[#9E988C]">{ch}</span>
          <div className="flex flex-1 items-center gap-[3px]">
            {Array.from({ length: bars }).map((_, i) => {
              const segColor = i >= 10 ? '#FF4D1C' : i >= 7 ? '#F59E0B' : accent || '#10B981';
              const delay = ((i * 97 + rowIdx * 211) % 640) / 1000;
              return (
                <span
                  key={i}
                  className={`h-[6px] flex-1 ${playing ? 'vu-seg-active' : 'opacity-[0.14]'}`}
                  style={{
                    backgroundColor: segColor,
                    animationDelay: playing ? `${delay}s` : undefined,
                    opacity: playing ? undefined : i < 1 ? 0.28 : 0.12
                  }}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
});

const TurntablePlatter = React.memo(function TurntablePlatter({ isPlaying, accent, thumb, size = 180 }) {
  return (
    <div className="relative shrink-0 select-none" style={{ width: size, height: size }} aria-hidden="true">
      <div
        className="relative flex h-full w-full items-center justify-center rounded-full border-2 border-[#35322E] p-1.5 shadow-[inset_0_2px_10px_rgba(0,0,0,0.85),0_8px_24px_rgba(0,0,0,0.55)]"
        style={{ background: '#0B0B0A' }}
      >
        <div
          className={`vinyl-disc relative flex h-full w-full items-center justify-center rounded-full ${
            isPlaying ? 'vinyl-spinning' : 'vinyl-paused'
          }`}
          style={{
            background:
              'repeating-radial-gradient(circle at center, #111110 0px, #111110 2.5px, #1F1E1B 3.5px, #0D0D0C 5.2px)'
          }}
        >
          <div
            className="pointer-events-none absolute inset-0 rounded-full opacity-25"
            style={{
              background:
                'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.45) 28deg, transparent 62deg, transparent 180deg, rgba(255,255,255,0.28) 210deg, transparent 245deg)'
            }}
          />
          <div
            className="relative flex h-[48%] w-[48%] items-center justify-center overflow-hidden rounded-full border-2 shadow-inner"
            style={{ borderColor: accent || '#FF4D1C', backgroundColor: '#191816' }}
          >
            <MediaThumb
              src={thumb}
              width={86}
              height={86}
              className="h-full w-full object-cover"
              fallbackClassName="flex h-full w-full items-center justify-center"
              fallback={<Disc3 className="h-8 w-8 text-[#5A564D]" />}
            />
            <span className="absolute h-2.5 w-2.5 rounded-full border border-black bg-[#F4F1EA] shadow" />
          </div>
        </div>
      </div>
      <svg viewBox="0 0 120 120" className="pointer-events-none absolute -right-2.5 -top-1 h-full w-full overflow-visible">
        <g
          className="tonearm-pivot"
          style={{
            transformOrigin: '104px 16px',
            transform: isPlaying ? 'rotate(20deg)' : 'rotate(-6deg)'
          }}
        >
          <circle cx="104" cy="16" r="9" fill="#2A2825" stroke="#5A554C" strokeWidth="1.5" />
          <circle cx="104" cy="16" r="3.5" fill={isPlaying ? accent || '#FF4D1C' : '#7D786E'} />
          <line x1="104" y1="16" x2="90" y2="74" stroke="#D7D2C7" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="90" y1="74" x2="80" y2="85" stroke="#B5B0A5" strokeWidth="2.8" strokeLinecap="square" />
          <rect x="74" y="82" width="11" height="6" rx="1" fill={accent || '#FF4D1C'} transform="rotate(38 79 85)" />
        </g>
      </svg>
    </div>
  );
});

const OnAirTurntablePanel = React.memo(function OnAirTurntablePanel({
  displayTitle,
  displaySub,
  isPlayingAny,
  liveAccent,
  thumb,
  activeDeckSession,
  allSourceSessions = [],
  onSelectSource,
  onTransport,
  onSwitchTab
}) {
  const [livePos, setLivePos] = useState(() => Number(activeDeckSession?.positionSec) || 0);
  const [scrubSec, setScrubSec] = useState(null);

  useEffect(() => {
    setLivePos(Number(activeDeckSession?.positionSec) || 0);
  }, [activeDeckSession?.positionSec, activeDeckSession?.id, activeDeckSession?.title]);

  useEffect(() => {
    if (!activeDeckSession?.isPlaying) return;
    let timer = null;
    const start = () => {
      if (timer || document.hidden) return;
      timer = setInterval(() => {
        setLivePos((p) => {
          const dur = Number(activeDeckSession?.durationSec) || 0;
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
  }, [activeDeckSession?.isPlaying, activeDeckSession?.durationSec, activeDeckSession?.id]);

  const duration = Number(activeDeckSession?.durationSec) || 0;
  const maxSec = duration > 0 ? Math.max(1, Math.round(duration)) : 100;
  const displayedPos = scrubSec !== null ? scrubSec : livePos;
  const clampedVal = duration > 0 ? Math.min(maxSec, Math.max(0, Math.round(displayedPos))) : 0;
  const canSeek = Boolean(activeDeckSession?.canSeek && duration > 0);

  const commitSeek = (v) => {
    setScrubSec(null);
    if (!canSeek) return;
    setLivePos(v);
    onTransport('seek', v);
  };

  return (
    <div className="sd-panel-fade hw-scroll sd-main-scroll absolute inset-0 flex flex-col gap-3 overflow-y-auto bg-[#111110] p-4">
      <div className="hw-well sd-contain-widget flex flex-col items-center gap-4 p-5">
        <TurntablePlatter
          isPlaying={isPlayingAny}
          accent={liveAccent}
          thumb={thumb}
          size={180}
        />

        <div className="w-full text-center">
          <div className="line-clamp-2 font-serif text-[20px] font-bold leading-tight text-[#F4F1EA]">
            {displayTitle}
          </div>
          <div className="mt-1 truncate font-mono text-[10.5px] text-[#A39E93]">
            {displaySub}
          </div>
        </div>

        {activeDeckSession && (
          <div className="flex w-full items-center gap-2">
            <span className="w-10 font-mono text-[9.5px] tabular-nums text-[#A39E93]">{formatTimeSec(displayedPos)}</span>
            <input
              type="range"
              min={0}
              max={maxSec}
              step={1}
              value={clampedVal}
              disabled={!canSeek}
              aria-label="Track progress"
              aria-valuetext={`${formatTimeSec(displayedPos)} of ${duration > 0 ? formatTimeSec(duration) : 'live stream'}`}
              onChange={(e) => setScrubSec(Number(e.target.value))}
              onPointerUp={(e) => commitSeek(Number(e.currentTarget.value))}
              onKeyUp={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
                  commitSeek(Number(e.currentTarget.value));
                }
              }}
              className="sd-range flex-1"
              style={{
                '--attr-min': 0,
                '--attr-max': maxSec,
                '--control-value': clampedVal,
                '--slider-fill-color': liveAccent
              }}
            />
            <span className="w-10 text-right font-mono text-[9.5px] tabular-nums text-[#A39E93]">
              {duration > 0 ? formatTimeSec(duration) : 'LIVE'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onTransport('prev')} className="hw-key flex h-10 w-10 items-center justify-center" aria-label="Previous track">
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onTransport('playPause')}
            className="flex h-10 w-16 items-center justify-center border border-black text-[#0E0E0D] shadow-[0_2px_0_rgba(0,0,0,0.9)] transition hover:brightness-110"
            style={{ backgroundColor: liveAccent }}
            aria-label={isPlayingAny ? 'Pause' : 'Play'}
          >
            {isPlayingAny ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
          <button type="button" onClick={() => onTransport('next')} className="hw-key flex h-10 w-10 items-center justify-center" aria-label="Next track">
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="w-full pt-1">
          <StereoVuMeter playing={isPlayingAny} accent={liveAccent} />
        </div>
      </div>

      {allSourceSessions.length > 0 && (
        <div className="hw-well p-3">
          <div className="mb-2 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#8E897E]">
            Active Media Sources
          </div>
          <div className="flex flex-wrap gap-1.5">
            {allSourceSessions.map((s) => {
              const active = s.id === activeDeckSession?.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSource?.(s)}
                  className={`inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[9px] font-bold uppercase ${
                    active ? 'text-[#0E0E0D]' : 'border-[#35322E] bg-[#171614] text-[#B5B0A5]'
                  }`}
                  style={active ? { backgroundColor: s.platformColor, borderColor: s.platformColor } : undefined}
                >
                  <PlatformMark platform={s.platform} className="h-3 w-3" />
                  <span>{s.platformShort}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" onClick={() => onSwitchTab('ytmusic')} className="hw-key flex flex-col items-center gap-1 py-2.5 font-mono text-[8.5px] font-bold uppercase text-[#FF4D6D]">
          <YouTubeMusicMark className="h-4 w-4" />
          <span>YT Music</span>
        </button>
        <button type="button" onClick={() => onSwitchTab('youtube')} className="hw-key flex flex-col items-center gap-1 py-2.5 font-mono text-[8.5px] font-bold uppercase text-[#FF4D1C]">
          <YouTubeMark className="h-4 w-4" />
          <span>YouTube</span>
        </button>
        <button type="button" onClick={() => onSwitchTab('spotify')} className="hw-key flex flex-col items-center gap-1 py-2.5 font-mono text-[8.5px] font-bold uppercase text-[#1DB954]">
          <SpotifyMark className="h-4 w-4" />
          <span>Spotify</span>
        </button>
      </div>
    </div>
  );
});

export default OnAirTurntablePanel;
