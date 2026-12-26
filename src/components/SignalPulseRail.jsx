import React from 'react';
import { Sparkles } from 'lucide-react';

export default function SignalPulseRail({
  mediaMeta,
  modelCount = 0,
  assetCount = 0,
  newsCount = 0,
  videoCount = 0,
  onSynthesize,
  onToggleMedia,
}) {
  const isPlaying = Boolean(mediaMeta?.isPlaying);
  const accent = mediaMeta?.platformColor || '#10b981';

  return (
    <div className="sd-pulse-rail">
      <button
        type="button"
        className={`sd-eq-pill${isPlaying ? ' is-playing' : ''}`}
        onClick={onToggleMedia}
        title={isPlaying ? `Now playing: ${mediaMeta?.title || 'Media'} — click to toggle Studio` : 'Open/collapse TP-1 Media Studio'}
        aria-label={isPlaying ? 'Toggle live media studio (playing)' : 'Toggle media studio'}
      >
        <span className="sd-eq-bars" aria-hidden="true">
          <i className="sd-eq-bar" style={{ '--eq-d': '0ms', '--eq-c': isPlaying ? accent : undefined }} />
          <i className="sd-eq-bar" style={{ '--eq-d': '140ms', '--eq-c': isPlaying ? accent : undefined }} />
          <i className="sd-eq-bar" style={{ '--eq-d': '60ms', '--eq-c': isPlaying ? accent : undefined }} />
          <i className="sd-eq-bar" style={{ '--eq-d': '210ms', '--eq-c': isPlaying ? accent : undefined }} />
          <i className="sd-eq-bar" style={{ '--eq-d': '100ms', '--eq-c': isPlaying ? accent : undefined }} />
        </span>
        <span className="sd-eq-label">
          {isPlaying ? (mediaMeta?.platformShort || 'ON AIR') : 'TP-1'}
        </span>
      </button>

      <div className="sd-counts-pill hidden whitespace-nowrap text-[9.5px] tabular-nums min-[1520px]:flex">
        <span className="sd-live-dot" aria-hidden="true" />
        <span>{modelCount} Models · {assetCount} Assets · {newsCount} Briefs · {videoCount} Videos</span>
      </div>

      <button
        type="button"
        className="sd-synth-btn shrink-0 whitespace-nowrap text-[9.5px]"
        onClick={onSynthesize}
        title="Synthesize top AI model, market mover & headline with AI (Ctrl+K)"
      >
        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Synthesize</span>
      </button>
    </div>
  );
}
