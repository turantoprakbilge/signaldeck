import React from 'react';

export function SpotifyMark({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.59 14.42a.62.62 0 0 1-.86.21c-2.35-1.44-5.31-1.76-8.8-.96a.62.62 0 1 1-.28-1.22c3.82-.87 7.1-.5 9.73 1.11.29.18.39.57.21.86zm1.22-2.72a.78.78 0 0 1-1.07.26c-2.69-1.65-6.79-2.13-9.97-1.17a.78.78 0 0 1-.45-1.49c3.64-1.1 8.15-.57 11.23 1.33.37.22.49.7.26 1.07zm.11-2.83C14.7 8.95 9.38 8.77 6.3 9.7a.94.94 0 1 1-.54-1.79c3.53-1.07 9.4-.86 13.11 1.34a.94.94 0 0 1-.95 1.62z" />
    </svg>
  );
}

export function YouTubeMusicMark({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <circle cx="12" cy="12" r="6" stroke="#111110" strokeWidth="1.2" />
      <polygon points="10,8.7 15.6,12 10,15.3" fill="#FAF7F0" />
    </svg>
  );
}

export function YouTubeMark({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M21.58 7.19a2.51 2.51 0 0 0-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.81.42a2.51 2.51 0 0 0-1.77 1.77C2 8.75 2 12 2 12s0 3.25.42 4.81a2.51 2.51 0 0 0 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.81-.42a2.51 2.51 0 0 0 1.77-1.77C22 15.25 22 12 22 12s0-3.25-.42-4.81zM10 15V9l5.2 3L10 15z" />
    </svg>
  );
}

export function PlatformMark({ platform, className = 'h-3.5 w-3.5' }) {
  if (platform === 'spotify') return <SpotifyMark className={className} />;
  if (platform === 'ytmusic') return <YouTubeMusicMark className={className} />;
  if (platform === 'youtube') return <YouTubeMark className={className} />;
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function formatTimeSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function buildCrossSearchUrls(session) {
  const q = [session?.artist, session?.title].filter(Boolean).join(' ').trim();
  if (!q) {
    return {
      spotify: 'spotify:',
      ytmusic: 'https://music.youtube.com/',
      youtube: 'https://www.youtube.com/'
    };
  }
  const cleanQ = q.replace(/🔴\s*Live\s*[-–—]?\s*/gi, '').replace(/\[[^\]]+\]/g, '').trim();
  return {
    spotify: `spotify:search:${encodeURIComponent(cleanQ)}`,
    spotifyWeb: `https://open.spotify.com/search/${encodeURIComponent(cleanQ)}`,
    ytmusic: `https://music.youtube.com/search?q=${encodeURIComponent(cleanQ)}`,
    youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQ)}`
  };
}
