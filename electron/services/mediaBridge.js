/**
 * SignalDeck Media Bridge — Live Windows SMTC control + app launcher
 * Uses a single persistent PowerShell/WinRT worker (shell: false) with zero npm deps.
 */

const { spawn, execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { shell } = require('electron');

const BRIDGE_SCRIPT = path.join(__dirname, 'smtc-bridge.ps1');
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const IS_LINUX = process.platform === 'linux';

const PLATFORM_META = {
  spotify: { id: 'spotify', label: 'Spotify', short: 'SPOTIFY', color: '#1DB954' },
  ytmusic: { id: 'ytmusic', label: 'YouTube Music', short: 'YT MUSIC', color: '#FF0033' },
  youtube: { id: 'youtube', label: 'YouTube', short: 'YOUTUBE', color: '#FF4D1C' },
  media: { id: 'media', label: 'System Media', short: 'MEDIA', color: '#F59E0B' }
};

function findPreferredBrowser() {
  const candidates = IS_MAC
    ? [
        { name: 'Brave', path: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' },
        { name: 'Chrome', path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
        { name: 'Edge', path: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' }
      ]
    : IS_LINUX
      ? [
          { name: 'Brave', path: '/usr/bin/brave-browser' },
          { name: 'Brave', path: '/usr/bin/brave' },
          { name: 'Brave', path: '/snap/bin/brave' },
          { name: 'Chrome', path: '/usr/bin/google-chrome' },
          { name: 'Chromium', path: '/usr/bin/chromium' },
          { name: 'Chromium', path: '/usr/bin/chromium-browser' },
          { name: 'Chromium', path: '/snap/chromium/current/usr/lib/chromium-browser/chrome' },
          { name: 'Chromium', path: '/snap/bin/chromium' },
          { name: 'Edge', path: '/usr/bin/microsoft-edge' }
        ]
      : [
          { name: 'Brave', path: 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe' },
          {
            name: 'Brave',
            path: process.env.LOCALAPPDATA
              ? path.join(process.env.LOCALAPPDATA, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
              : ''
          },
          { name: 'Chrome', path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
          {
            name: 'Chrome',
            path: process.env.LOCALAPPDATA
              ? path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
              : ''
          },
          { name: 'Edge', path: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
          { name: 'Edge', path: 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe' }
        ].filter((c) => c.path);
  return candidates.find((c) => fs.existsSync(c.path)) || null;
}

function findBraveExe() {
  const found = findPreferredBrowser();
  return found ? found.path : null;
}

function getPreferredBrowserName() {
  const found = findPreferredBrowser();
  return found ? found.name : 'Browser';
}

function classifyPlatform(session, windowHints = []) {
  const appId = String(session.appId || '').toLowerCase();
  const title = String(session.title || '').toLowerCase();
  const album = String(session.album || '').toLowerCase();

  if (appId.includes('spotify')) return PLATFORM_META.spotify;

  const isBrowser =
    appId.includes('brave') ||
    appId.includes('chrome') ||
    appId.includes('edge') ||
    appId.includes('firefox') ||
    appId.includes('opera') ||
    appId.includes('vivaldi');

  const hints = (windowHints || []).map((h) => String(h.title || '').toLowerCase());
  const matchesHint = (needle) => hints.some((h) => h.includes(needle));

  if (appId.includes('youtube music') || appId.includes('ytmusic') || appId.includes('music.youtube')) {
    return PLATFORM_META.ytmusic;
  }
  if (appId.includes('youtube')) {
    return PLATFORM_META.youtube;
  }

  if (isBrowser) {
    // Prefer exact match when browser title contains current track title + platform suffix
    if (title) {
      const shortTitle = title.slice(0, Math.min(28, title.length));
      for (const h of hints) {
        if (!h.includes(shortTitle)) continue;
        if (h.includes('youtube music')) return PLATFORM_META.ytmusic;
        if (h.includes('spotify')) return PLATFORM_META.spotify;
        if (h.includes('youtube')) return PLATFORM_META.youtube;
      }
    }
    if (matchesHint('youtube music')) return PLATFORM_META.ytmusic;
    if (matchesHint('open.spotify') || matchesHint(' - spotify')) return PLATFORM_META.spotify;
    if (matchesHint('- youtube')) return PLATFORM_META.youtube;
    if (album && title && !title.includes('live -') && !title.includes('|')) {
      return PLATFORM_META.ytmusic;
    }
    const browserTag = appId.includes('brave')
      ? 'BRAVE'
      : appId.includes('chrome')
      ? 'CHROME'
      : appId.includes('edge')
      ? 'EDGE'
      : appId.includes('firefox')
      ? 'FIREFOX'
      : 'BROWSER';
    return { id: 'media', label: `${browserTag} Media`, short: `${browserTag} · MEDIA`, color: '#F59E0B' };
  }

  return PLATFORM_META.media;
}

class MediaBridge {
  constructor({ onUpdate } = {}) {
    this.onUpdate = onUpdate || (() => {});
    this.proc = null;
    this.stdoutBuf = '';
    this.stopping = false;
    this.restartTimer = null;
    this.selectedSessionId = null;
    this.lastEmitDigest = '';
    this.lastEmitAt = 0;
    this.lastEmittedPos = -1;
    this.thumbCache = new Map();
    this.pollingPaused = false;
    this.exitHandler = () => this.killNow();
    process.once('exit', this.exitHandler);
    this.macTimer = null;
    this.macPolling = false;
    this.linuxTimer = null;
    this.linuxPolling = false;
    this.state = {
      available: IS_WIN || IS_MAC || IS_LINUX,
      connected: false,
      activeSession: null,
      sessions: [],
      selectedSessionId: null,
      updatedAt: null
    };
  }

  getState() {
    return this.state;
  }

  startMacPoller() {
    if (this.macTimer || this.stopping) return;
    const poll = () => {
      if (this.stopping || this.pollingPaused || this.macPolling) return;
      this.macPolling = true;
      const script = [
        'set out to ""',
        'if application "Spotify" is running then',
        '  try',
        '    tell application "Spotify"',
        '      set st to player state as string',
        '      if st is not "stopped" then',
        '        set t to name of current track',
        '        set a to artist of current track',
        '        set al to album of current track',
        '        set pos to player position',
        '        set dur to (duration of current track) / 1000',
        '        set art to artwork url of current track',
        '        set out to out & "spotify" & tab & st & tab & t & tab & a & tab & al & tab & pos & tab & dur & tab & art & linefeed',
        '      end if',
        '    end tell',
        '  end try',
        'end if',
        'if application "Music" is running then',
        '  try',
        '    tell application "Music"',
        '      set st to player state as string',
        '      if st is not "stopped" then',
        '        set t to name of current track',
        '        set a to artist of current track',
        '        set al to album of current track',
        '        set pos to player position',
        '        set dur to duration of current track',
        '        set out to out & "music" & tab & st & tab & t & tab & a & tab & al & tab & pos & tab & dur & tab & linefeed',
        '      end if',
        '    end tell',
        '  end try',
        'end if',
        'return out'
      ].join('\n');
      execFile('/usr/bin/osascript', ['-e', script], { timeout: 2500 }, (err, stdout) => {
        this.macPolling = false;
        if (err || this.stopping) return;
        const lines = String(stdout || '').split('\n').map((l) => l.trim()).filter(Boolean);
        const sessions = lines.map((line) => {
          const [kind, rawState, title = '', artist = '', album = '', pos = '0', dur = '0', artUrl = ''] = line.split('\t');
          const status = rawState === 'playing' ? 'Playing' : 'Paused';
          const isSpotify = kind === 'spotify';
          return {
            id: isSpotify ? 'mac:spotify' : 'mac:music',
            appId: isSpotify ? 'Spotify' : 'Apple Music',
            isCurrent: status === 'Playing',
            status,
            title,
            artist,
            album,
            positionSec: Number(pos) || 0,
            durationSec: Number(dur) || 0,
            canPlayPause: true,
            canNext: true,
            canPrev: true,
            canSeek: true,
            thumbnailKey: artUrl || '',
            thumbnailDataUrl: artUrl || null
          };
        });
        this.handleLine(JSON.stringify({ type: 'state', sessions, windowHints: [] }));
      });
    };
    poll();
    this.macTimer = setInterval(poll, 2500);
    if (this.macTimer.unref) this.macTimer.unref();
  }

  controlMac(action, value) {
    const active = this.state.activeSession;
    const appName = active?.id === 'mac:music' ? 'Music' : 'Spotify';
    const cmdMap = {
      playPause: 'playpause',
      play: 'play',
      pause: 'pause',
      next: 'next track',
      prev: 'previous track',
      stop: 'stop'
    };
    let expr = cmdMap[action];
    if (action === 'seek') {
      const sec = Math.max(0, Number(value) || 0);
      expr = `set player position to ${sec.toFixed(1)}`;
    }
    if (!expr) return false;
    execFile('/usr/bin/osascript', ['-e', `tell application "${appName}" to ${expr}`], { timeout: 2500 }, () => {});
    return true;
  }

  startLinuxPoller() {
    if (this.linuxTimer || this.stopping) return;
    const fmt = '{{playerName}}\t{{status}}\t{{title}}\t{{artist}}\t{{album}}\t{{position}}\t{{mpris:length}}\t{{mpris:artUrl}}';
    const poll = () => {
      if (this.stopping || this.pollingPaused || this.linuxPolling) return;
      this.linuxPolling = true;
      execFile('playerctl', ['-a', 'metadata', '--format', fmt], { timeout: 2500 }, (err, stdout) => {
        this.linuxPolling = false;
        if (this.stopping) return;
        if (err) {
          this.handleLine(JSON.stringify({ type: 'state', sessions: [], windowHints: [] }));
          return;
        }
        const lines = String(stdout || '').split('\n').map((l) => l.trim()).filter(Boolean);
        const sessions = lines.map((line, idx) => {
          const [player = '', rawStatus = '', title = '', artist = '', album = '', posUs = '0', lenUs = '0', artUrl = ''] = line.split('\t');
          const status = rawStatus === 'Playing' ? 'Playing' : (rawStatus === 'Paused' ? 'Paused' : 'Stopped');
          return {
            id: `mpris:${player || idx}`,
            appId: player || 'Media Player',
            isCurrent: status === 'Playing',
            status,
            title,
            artist,
            album,
            positionSec: Math.max(0, (Number(posUs) || 0) / 1e6),
            durationSec: Math.max(0, (Number(lenUs) || 0) / 1e6),
            canPlayPause: true,
            canNext: true,
            canPrev: true,
            canSeek: true,
            thumbnailKey: artUrl || '',
            thumbnailDataUrl: /^https?:|^file:/i.test(artUrl || '') ? artUrl : null
          };
        });
        this.handleLine(JSON.stringify({ type: 'state', sessions, windowHints: [] }));
      });
    };
    poll();
    this.linuxTimer = setInterval(poll, 2500);
    if (this.linuxTimer.unref) this.linuxTimer.unref();
  }

  controlLinux(action, value) {
    const activeId = String(this.selectedSessionId || this.state.activeSession?.id || '');
    const player = activeId.startsWith('mpris:') ? activeId.slice('mpris:'.length) : '';
    const args = player ? ['-p', player] : [];
    const cmdMap = {
      playPause: ['play-pause'],
      play: ['play'],
      pause: ['pause'],
      next: ['next'],
      prev: ['previous'],
      stop: ['stop']
    };
    let tail = cmdMap[action];
    if (action === 'seek') {
      const sec = Math.max(0, Number(value) || 0);
      tail = ['position', sec.toFixed(1)];
    }
    if (!tail) return false;
    execFile('playerctl', [...args, ...tail], { timeout: 2500 }, () => {});
    return true;
  }

  start() {
    if (IS_MAC) {
      this.startMacPoller();
      return;
    }
    if (IS_LINUX) {
      this.startLinuxPoller();
      return;
    }
    if (!IS_WIN || this.proc || this.stopping) return;
    if (!fs.existsSync(BRIDGE_SCRIPT)) {
      this.state = { ...this.state, available: false, connected: false };
      return;
    }

    try {
      this.proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', BRIDGE_SCRIPT],
        {
          shell: false,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe']
        }
      );
    } catch (err) {
      console.warn('[mediaBridge] Failed to spawn PowerShell SMTC worker:', err.message);
      this.proc = null;
      return;
    }

    this.stdoutBuf = '';
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => {
      this.stdoutBuf += chunk;
      let nlIdx;
      while ((nlIdx = this.stdoutBuf.indexOf('\n')) >= 0) {
        const line = this.stdoutBuf.slice(0, nlIdx).trim();
        this.stdoutBuf = this.stdoutBuf.slice(nlIdx + 1);
        if (line) this.handleLine(line);
      }
    });

    this.proc.stderr.on('data', () => {
      // Keep stderr drained so pipe never blocks
    });

    this.proc.on('close', () => {
      this.proc = null;
      if (!this.stopping) {
        this.state = { ...this.state, connected: false };
        this.restartTimer = setTimeout(() => {
          this.restartTimer = null;
          this.start();
        }, 4000);
      }
    });

    this.proc.on('error', (err) => {
      console.warn('[mediaBridge] Worker error:', err.message);
      this.proc = null;
    });
  }

  handleLine(line) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.type === 'error') {
      this.state = { ...this.state, connected: false, error: msg.message };
      this.onUpdate(this.state);
      return;
    }
    if (msg.type !== 'state') return;

    const rawSessions = Array.isArray(msg.sessions) ? msg.sessions : [];
    const hints = Array.isArray(msg.windowHints) ? msg.windowHints : [];

    const sessions = rawSessions.map((s) => {
      const platform = classifyPlatform(s, hints);
      const tKey = s.thumbnailKey || '';
      if (tKey && s.thumbnailDataUrl) {
        if (this.thumbCache.has(tKey)) this.thumbCache.delete(tKey);
        else if (this.thumbCache.size >= 8) {
          const oldest = this.thumbCache.keys().next().value;
          if (oldest !== undefined) this.thumbCache.delete(oldest);
        }
        this.thumbCache.set(tKey, s.thumbnailDataUrl);
      }
      const cachedThumb = s.thumbnailDataUrl || (tKey ? this.thumbCache.get(tKey) || null : null);
      return {
        id: s.id,
        appId: s.appId,
        isCurrent: Boolean(s.isCurrent),
        platform: platform.id,
        platformLabel: platform.label,
        platformShort: platform.short,
        platformColor: platform.color,
        status: s.status || 'Closed',
        isPlaying: s.status === 'Playing',
        title: s.title || '',
        artist: s.artist || '',
        album: s.album || '',
        positionSec: Number(s.positionSec) || 0,
        durationSec: Number(s.durationSec) || 0,
        canPlayPause: Boolean(s.canPlayPause),
        canNext: Boolean(s.canNext),
        canPrev: Boolean(s.canPrev),
        canSeek: Boolean(s.canSeek),
        thumbnailKey: tKey,
        thumbnailDataUrl: cachedThumb
      };
    });

    // Pick active session: explicit selection > Playing session > SMTC current > first with title
    let active = null;
    if (this.selectedSessionId) {
      active = sessions.find((s) => s.id === this.selectedSessionId) || null;
    }
    if (!active) {
      active =
        sessions.find((s) => s.isPlaying) ||
        sessions.find((s) => s.isCurrent && s.title) ||
        sessions.find((s) => s.title) ||
        sessions[0] ||
        null;
    }

    const updatedAt = new Date().toISOString();
    this.state = {
      available: true,
      connected: true,
      activeSession: active,
      sessions,
      selectedSessionId: this.selectedSessionId,
      updatedAt
    };

    // Emit immediately on track/status/session/artwork change; throttle pure position ticks
    // (renderers already interpolate 1s locally while playing)
    const now = Date.now();
    const pos = Math.round(active?.positionSec || 0);
    const structDigest = JSON.stringify({
      sid: active?.id,
      st: active?.status,
      t: active?.title,
      a: active?.artist,
      d: Math.round(active?.durationSec || 0),
      tk: active?.thumbnailKey,
      cnt: sessions.length,
      sel: this.selectedSessionId
    });
    const structChanged = structDigest !== this.lastEmitDigest;
    const expectedPos = active?.isPlaying ? this.lastEmittedPos + (now - this.lastEmitAt) / 1000 : this.lastEmittedPos;
    const jumped = this.lastEmittedPos < 0 || Math.abs(pos - expectedPos) > 3;
    const heartbeatDue = Boolean(active?.isPlaying) && now - this.lastEmitAt >= 5000;

    if (structChanged || jumped || heartbeatDue) {
      this.lastEmitDigest = structDigest;
      this.lastEmitAt = now;
      this.lastEmittedPos = pos;
      // Omit duplicate multi-KB/MB base64 thumbnails on pure position heartbeats
      if (!structChanged && active?.thumbnailDataUrl) {
        this.onUpdate({
          ...this.state,
          activeSession: { ...active, thumbnailDataUrl: undefined },
          sessions: sessions.map((s) => ({ ...s, thumbnailDataUrl: undefined })),
          positionOnly: true
        });
      } else {
        this.onUpdate(this.state);
      }
    }
  }

  selectSession(sessionId) {
    this.selectedSessionId = sessionId || null;
    this.sendCommand({ cmd: 'poll' });
    // Re-evaluate immediately from current sessions
    const sessions = this.state.sessions || [];
    const nextActive = sessionId
      ? sessions.find((s) => s.id === sessionId) || this.state.activeSession
      : sessions.find((s) => s.isPlaying) || sessions.find((s) => s.title) || sessions[0] || null;
    this.state = {
      ...this.state,
      selectedSessionId: this.selectedSessionId,
      activeSession: nextActive
    };
    this.lastEmitDigest = '';
    this.onUpdate(this.state);
    return this.state;
  }

  sendCommand(obj) {
    if (!this.proc || !this.proc.stdin || this.proc.stdin.destroyed) return false;
    try {
      this.proc.stdin.write(`${JSON.stringify(obj)}\n`, 'utf8');
      return true;
    } catch {
      return false;
    }
  }

  control(action, value) {
    const allowed = new Set(['playPause', 'play', 'pause', 'next', 'prev', 'stop', 'seek']);
    if (!allowed.has(action)) return false;
    if (IS_MAC) return this.controlMac(action, value);
    if (IS_LINUX) return this.controlLinux(action, value);
    const sessionId = this.selectedSessionId || this.state.activeSession?.id || '';
    const payload = { cmd: action, sessionId };
    if (action === 'seek') {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0) return false;
      payload.seconds = num;
    }
    return this.sendCommand(payload);
  }

  launchApp(platform, rawUrl, mode = 'app') {
    const urlMap = {
      spotify: rawUrl && /^(https?:|spotify:)/i.test(rawUrl) ? rawUrl : 'spotify:',
      ytmusic:
        rawUrl && /^https?:\/\/(music\.youtube\.com|www\.youtube\.com)/i.test(rawUrl)
          ? rawUrl
          : 'https://music.youtube.com/',
      youtube:
        rawUrl && /^https?:\/\/(www\.youtube\.com|youtu\.be|music\.youtube\.com)/i.test(rawUrl)
          ? rawUrl
          : 'https://www.youtube.com/'
    };
    const targetUrl = urlMap[platform] || (rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : null);
    if (!targetUrl) return false;

    if (targetUrl.startsWith('spotify:')) {
      shell.openExternal(targetUrl).catch(() => {});
      return true;
    }

    if (mode === 'app') {
      const braveExe = findBraveExe();
      if (braveExe) {
        try {
          const child = spawn(braveExe, [`--app=${targetUrl}`], {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
          });
          child.unref();
          return true;
        } catch {
          // fallback below
        }
      }
    }

    shell.openExternal(targetUrl).catch(() => {});
    return true;
  }

  setPollingPaused(paused) {
    const next = Boolean(paused);
    if (this.pollingPaused === next) return;
    this.pollingPaused = next;
    this.sendCommand({ cmd: next ? 'pausePoll' : 'resumePoll' });
  }

  killNow() {
    if (this.proc) {
      try { this.proc.kill(); } catch {}
      this.proc = null;
    }
  }

  stop() {
    this.stopping = true;
    if (this.macTimer) {
      clearInterval(this.macTimer);
      this.macTimer = null;
    }
    if (this.linuxTimer) {
      clearInterval(this.linuxTimer);
      this.linuxTimer = null;
    }
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    const p = this.proc;
    this.proc = null;
    if (p) {
      try {
        if (p.stdin && !p.stdin.destroyed) {
          p.stdin.write('{"cmd":"quit"}\n', 'utf8');
        }
      } catch {}
      const timer = setTimeout(() => {
        try {
          if (!p.killed) p.kill();
        } catch {}
      }, 300);
      if (timer.unref) timer.unref();
    }
  }
}

module.exports = { MediaBridge, PLATFORM_META, findBraveExe, findPreferredBrowser, getPreferredBrowserName };
