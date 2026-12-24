/**
 * Local Antigravity CLI (`agy.exe`) Summarizer & Hourly Executive Brief Engine
 * Spawns agy.exe safely with `shell: false`, batches 5 articles per prompt,
 * strictly extracts JSON, and gracefully falls back per article on errors.
 */

const { spawn, execFile } = require('child_process');
const { promisify } = require('util');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const {
  AGY_MODEL_ID,
  API_MODEL_ID,
  ALLOWED_MODELS,
  normalizeModel,
  isApiModel,
  hasGeminiApiKey,
  isUserCancelError,
  runGeminiApi
} = require('./geminiApiBackup');

const execFileAsync = promisify(execFile);

const MAX_STDOUT_BYTES = 2 * 1024 * 1024;
const MAX_STDERR_BYTES = 128 * 1024;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const NEGATIVE_CACHE_TTL_MS = 60 * 1000;
const POSITIVE_MODELS_TTL_MS = 5 * 60 * 1000;

const CHAT_MEDIA_DIR = process.env.SIGNALDECK_DATA_DIR
  ? path.join(path.resolve(process.env.SIGNALDECK_DATA_DIR), 'chat-media')
  : path.join(__dirname, '..', '..', 'data', 'chat-media');
const ALLOWED_CHAT_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp',
  '.pdf', '.txt', '.md', '.csv', '.json', '.log', '.xml', '.yaml', '.yml',
  '.docx', '.xlsx', '.pptx', '.doc', '.xls', '.ppt',
  '.mp3', '.wav', '.m4a', '.ogg', '.mp4', '.webm',
  '.js', '.ts', '.jsx', '.tsx', '.py', '.cs', '.sql', '.html', '.css'
]);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']);
const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/bmp': '.bmp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'text/csv': '.csv',
  'application/json': '.json',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/mp4': '.m4a',
  'audio/ogg': '.ogg',
  'video/mp4': '.mp4',
  'video/webm': '.webm'
};
const EXT_TO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

let activeChatChild = null;
let activeChatAbort = null;
let chatCancelled = false;

// Persistent warm stream-json worker (Node.js pipes are BOM-free)
let chatWorker = null; // { child, stdoutBuf, waitInit, initDone, initError, convId, model, webEnabled, mediaDir, turnCount, busy, onLine }

function formatToolPhase(toolName) {
  const t = String(toolName || '').toLowerCase();
  if (!t) return 'Running tool...';
  if (t.includes('search_web') || t.includes('firecrawl_search')) return 'Searching the web...';
  if (t.includes('firecrawl_scrape') || t.includes('read_url')) return 'Reading web page...';
  if (t.includes('read_file') || t.includes('view_file')) return 'Reading file...';
  if (t.includes('write_file') || t.includes('edit_file')) return 'Writing file...';
  if (t.includes('invoke_subagent') || t.includes('image')) return 'Generating / delegating...';
  if (t.includes('run_command')) return 'Running command...';
  return `Running ${toolName}...`;
}

function killChatWorker() {
  if (!chatWorker) return;
  const w = chatWorker;
  chatWorker = null;
  if (w.child) {
    killProcessTree(w.child);
  }
  w.onLine = null;
  w.resolveInit?.();
}

function isChatWorkerAlive(w) {
  return Boolean(w && w.child && !w.child.killed && w.child.exitCode === null);
}

function needsWorkerRestart({ model, webEnabled, conversationId, mediaDir }) {
  if (!isChatWorkerAlive(chatWorker)) return true;
  if (String(chatWorker.model || '') !== String(model || '')) return true;
  if (Boolean(chatWorker.webEnabled) !== Boolean(webEnabled)) return true;
  if (String(chatWorker.mediaDir || '') !== String(mediaDir || '')) return true;
  if (!conversationId) return chatWorker.turnCount > 0;
  return String(chatWorker.convId || '') !== String(conversationId);
}

function startChatWorker({ agyPath, model, webEnabled, conversationId, mediaDir }) {
  killChatWorker();
  const args = [];
  const cleanModel = String(model || '').trim();
  if (cleanModel && cleanModel !== 'default' && isSafeModelId(cleanModel)) {
    args.push('--model', cleanModel);
  }
  if (webEnabled !== false) {
    args.push('--mode', 'auto');
  }
  args.push(
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--disable-slash-commands',
    '--add-dir', mediaDir
  );
  if (conversationId && /^[a-zA-Z0-9-]{8,64}$/.test(String(conversationId))) {
    args.push('--conversation', String(conversationId));
  }

  const child = spawn(agyPath, args, {
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe']
  });

  const w = {
    child,
    stdoutBuf: '',
    initDone: false,
    initError: null,
    convId: conversationId || '',
    model: cleanModel && cleanModel !== 'default' ? cleanModel : '',
    webEnabled: webEnabled !== false,
    mediaDir,
    turnCount: 0,
    busy: false,
    pendingLines: [],
    onLine: null,
    waitInit: null,
    resolveInit: null
  };
  w.waitInit = new Promise((resolve) => { w.resolveInit = resolve; });

  const handleLine = (line) => {
    const trimmed = String(line || '').trim();
    if (!trimmed) return;
    if (!w.initDone) {
      try {
        const obj = JSON.parse(trimmed);
        if (obj.event === 'init') {
          if (obj.conversation_id) w.convId = obj.conversation_id;
          w.initDone = true;
          w.resolveInit?.();
          return;
        }
      } catch {}
    }
    if (w.onLine) w.onLine(trimmed);
    else w.pendingLines.push(trimmed);
  };

  child.stdout.on('data', (chunk) => {
    w.stdoutBuf += chunk.toString('utf8');
    let nl;
    while ((nl = w.stdoutBuf.indexOf('\n')) >= 0) {
      const line = w.stdoutBuf.slice(0, nl);
      w.stdoutBuf = w.stdoutBuf.slice(nl + 1);
      handleLine(line);
    }
  });
  child.stderr.on('data', () => {});
  child.on('error', (err) => {
    w.initError = err.message;
    w.initDone = true;
    w.resolveInit?.();
    if (w.onLine) w.onLine(null, err);
    if (chatWorker === w) chatWorker = null;
  });
  child.on('close', () => {
    if (w.stdoutBuf.trim()) {
      const tail = w.stdoutBuf;
      w.stdoutBuf = '';
      handleLine(tail);
    }
    if (!w.initDone) {
      w.initError = 'agy.exe exited before initializing.';
      w.initDone = true;
      w.resolveInit?.();
    }
    if (w.onLine) w.onLine(null);
    if (chatWorker === w) chatWorker = null;
  });

  chatWorker = w;
  return w;
}

async function warmChatWorker({ model = '', webEnabled = true, conversationId = '' } = {}) {
  const normModel = normalizeModel(model);
  if (isApiModel(normModel)) {
    return { ok: hasGeminiApiKey(), status: hasGeminiApiKey() ? 'api' : 'unavailable' };
  }
  const agyPath = await resolveAgyPath();
  if (!agyPath) return { ok: hasGeminiApiKey(), status: hasGeminiApiKey() ? 'api-fallback' : 'unavailable', message: 'agy.exe not found' };
  const normConv = conversationId && /^[a-zA-Z0-9-]{8,64}$/.test(String(conversationId)) ? String(conversationId) : '';
  const mediaDir = ensureChatMediaDir();
  if (chatWorker?.busy) return { ok: true, status: 'busy' };
  if (!needsWorkerRestart({ model: normModel, webEnabled: webEnabled !== false, conversationId: normConv, mediaDir })) {
    return { ok: true, status: chatWorker.initDone ? 'warm' : 'warming', conversationId: chatWorker.convId };
  }
  startChatWorker({ agyPath, model: normModel, webEnabled: webEnabled !== false, conversationId: normConv, mediaDir });
  return { ok: true, status: 'warming' };
}

function shutdownChatWorker() {
  cancelActiveChat();
  killChatWorker();
}

function ensureChatMediaDir() {
  if (!fs.existsSync(CHAT_MEDIA_DIR)) {
    fs.mkdirSync(CHAT_MEDIA_DIR, { recursive: true });
  }
  return CHAT_MEDIA_DIR;
}

function getSafeMediaPath(filename) {
  const base = path.basename(String(filename || ''));
  if (!base || base !== filename || base.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(base)) {
    return null;
  }
  const full = path.resolve(ensureChatMediaDir(), base);
  const root = path.resolve(CHAT_MEDIA_DIR) + path.sep;
  if (!full.startsWith(root)) return null;
  return full;
}

function saveChatAttachment({ name = 'attachment', mimeType = '', dataBase64 = '', dataUrl = '' } = {}) {
  let b64 = String(dataBase64 || '').trim();
  let detectedMime = String(mimeType || '').trim().toLowerCase();
  if (!b64 && dataUrl) {
    const m = /^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,(.+)$/i.exec(String(dataUrl));
    if (!m) throw new Error('Invalid attachment data URL');
    if (m[1]) detectedMime = m[1].toLowerCase();
    b64 = m[2];
  }
  if (!b64) throw new Error('Empty attachment payload');

  const buf = Buffer.from(b64, 'base64');
  if (!buf.length) throw new Error('Attachment decoded to 0 bytes');
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new Error(`Attachment too large (${(buf.length / 1024 / 1024).toFixed(1)} MB; max 15 MB)`);
  }

  const rawName = path.basename(String(name || 'file'));
  let ext = path.extname(rawName).toLowerCase();
  if (!ext || !ALLOWED_CHAT_EXTS.has(ext)) {
    ext = MIME_TO_EXT[detectedMime] || '';
  }
  if (!ext || !ALLOWED_CHAT_EXTS.has(ext)) {
    throw new Error(`Unsupported file type: ${rawName || detectedMime || 'unknown'}`);
  }

  const stem = rawName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'file';
  const filename = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}-${stem}${ext}`;
  const dest = path.join(ensureChatMediaDir(), filename);
  fs.writeFileSync(dest, buf);

  return {
    id: filename,
    name: rawName,
    filename,
    mimeType: detectedMime || EXT_TO_MIME[ext] || 'application/octet-stream',
    size: buf.length,
    isImage: IMAGE_EXTS.has(ext),
    path: dest,
    url: `sdmedia://media/${encodeURIComponent(filename)}`
  };
}

function isAllowedImageHarvestSource(absPath) {
  const resolved = path.resolve(absPath).toLowerCase();
  const home = os.homedir();
  const allowedRoots = [
    path.resolve(CHAT_MEDIA_DIR),
    path.join(home, '.gemini', 'antigravity-cli', 'brain'),
    path.join(home, '.gemini', 'antigravity', 'brain')
  ].map((r) => path.resolve(r).toLowerCase() + path.sep);
  return allowedRoots.some((root) => resolved.startsWith(root));
}

function captureLocalImageToMedia(rawTarget) {
  try {
    let target = String(rawTarget || '').trim();
    if (!target || /^https?:\/\//i.test(target) || /^sdmedia:\/\//i.test(target) || /^data:/i.test(target)) {
      return null;
    }
    if (/^file:\/\//i.test(target)) {
      target = decodeURIComponent(target.replace(/^file:\/\/\//i, '').replace(/^file:\/\//i, ''));
      if (/^\/[a-zA-Z]:/.test(target)) target = target.slice(1);
      target = target.replace(/\//g, path.sep);
    } else if (/^\/?[a-zA-Z]:[\\/]/.test(target)) {
      if (target.startsWith('/')) target = target.slice(1);
      target = target.replace(/\//g, path.sep);
    } else {
      const candidate = path.join(ensureChatMediaDir(), path.basename(target));
      if (!fs.existsSync(candidate)) return null;
      target = candidate;
    }

    const ext = path.extname(target).toLowerCase();
    if (!IMAGE_EXTS.has(ext) || !fs.existsSync(target) || !isAllowedImageHarvestSource(target)) {
      return null;
    }

    const mediaDirResolved = path.resolve(ensureChatMediaDir()).toLowerCase() + path.sep;
    let filename;
    if (path.resolve(target).toLowerCase().startsWith(mediaDirResolved)) {
      filename = path.basename(target);
    } else {
      const stem = path.basename(target, ext).replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 32) || 'img';
      filename = `gen-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}-${stem}${ext}`;
      fs.copyFileSync(target, path.join(ensureChatMediaDir(), filename));
    }
    return { filename, url: `sdmedia://media/${encodeURIComponent(filename)}` };
  } catch {
    return null;
  }
}

function harvestMediaAndSources(text) {
  let md = String(text || '');
  const images = [];
  const seenImg = new Set();
  const sources = [];
  const seenSrc = new Set();

  // Rewrite markdown images ![alt](target)
  md = md.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (full, alt, target) => {
    const cleanTarget = target.replace(/^<|>$/g, '');
    if (/^https?:\/\//i.test(cleanTarget) || /^sdmedia:\/\//i.test(cleanTarget)) {
      if (!seenImg.has(cleanTarget)) {
        seenImg.add(cleanTarget);
        images.push({ alt: alt || 'Image', url: cleanTarget });
      }
      return full;
    }
    const captured = captureLocalImageToMedia(cleanTarget);
    if (captured) {
      if (!seenImg.has(captured.url)) {
        seenImg.add(captured.url);
        images.push({ alt: alt || captured.filename, url: captured.url, filename: captured.filename });
      }
      return `![${alt || captured.filename}](${captured.url})`;
    }
    return full;
  });

  // Convert markdown links pointing at local generated images into inline images too
  md = md.replace(/(?<!!)\[([^\]]*)\]\((file:\/\/\/[^)\s]+|[a-zA-Z]:[\\/][^)\s]+)\)/g, (full, label, target) => {
    const captured = captureLocalImageToMedia(target);
    if (captured) {
      if (!seenImg.has(captured.url)) {
        seenImg.add(captured.url);
        images.push({ alt: label || captured.filename, url: captured.url, filename: captured.filename });
      }
      return `![${label || captured.filename}](${captured.url})`;
    }
    return full;
  });

  // Extract cited web sources [label](https://...)
  const linkRe = /(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let m;
  while ((m = linkRe.exec(md)) !== null) {
    const url = m[2];
    if (!seenSrc.has(url)) {
      seenSrc.add(url);
      sources.push({ title: m[1].slice(0, 80), url });
    }
  }

  return { text: md, images, sources: sources.slice(0, 12) };
}

function cancelActiveChat() {
  let cancelled = false;
  if (activeChatAbort) {
    chatCancelled = true;
    try { activeChatAbort.abort(); } catch {}
    activeChatAbort = null;
    cancelled = true;
  }
  if (chatWorker?.busy) {
    chatCancelled = true;
    killChatWorker();
    cancelled = true;
  }
  if (activeChatChild) {
    chatCancelled = true;
    killProcessTree(activeChatChild);
    activeChatChild = null;
    cancelled = true;
  }
  return cancelled;
}

const DEFAULT_AGY_PATH = process.env.LOCALAPPDATA
  ? path.join(
      process.env.LOCALAPPDATA,
      'Microsoft',
      'WinGet',
      'Packages',
      'Google.AntigravityCLI_Microsoft.Winget.Source_8wekyb3d8bbwe',
      'agy.exe'
    )
  : '';

const ALLOWED_CATEGORIES = new Set([
  'AI Models',
  'DevTools',
  'Hardware',
  'Open Source',
  'Industry',
  'Research'
]);

let cachedAgyPath = null;
let cachedAgyCheckedAt = 0;
let inflightAgyResolve = null;

let cachedModels = null;
let cachedModelsAt = 0;
let inflightListModels = null;

let cachedDefaultModel = null;
let cachedDefaultModelAt = 0;

function readDefaultAgyModel() {
  if (cachedDefaultModel && Date.now() - cachedDefaultModelAt < 60 * 1000) {
    return cachedDefaultModel;
  }
  try {
    const profile = process.env.USERPROFILE || process.env.HOME || '';
    const settingsPath = path.join(profile, '.gemini', 'antigravity-cli', 'settings.json');
    if (fs.existsSync(settingsPath)) {
      const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      if (parsed && typeof parsed.model === 'string' && parsed.model.trim()) {
        cachedDefaultModel = parsed.model.trim();
        cachedDefaultModelAt = Date.now();
        return cachedDefaultModel;
      }
    }
  } catch {
    // ignore
  }
  cachedDefaultModel = 'CLI default';
  cachedDefaultModelAt = Date.now();
  return cachedDefaultModel;
}

function isSafeModelId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9._-]{1,80}$/.test(id.trim());
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === 'win32') {
    try {
      const tk = spawn('taskkill', ['/T', '/F', '/PID', String(child.pid)], {
        shell: false,
        windowsHide: true,
        stdio: 'ignore'
      });
      tk.on('error', () => {
        try { child.kill('SIGTERM'); } catch {}
      });
      return;
    } catch {}
  }
  try { child.kill('SIGTERM'); } catch {}
}

async function resolveAgyPath() {
  if (cachedAgyPath && Date.now() - cachedAgyCheckedAt < POSITIVE_MODELS_TTL_MS) {
    return cachedAgyPath;
  }
  if (!cachedAgyPath && cachedAgyCheckedAt > 0 && Date.now() - cachedAgyCheckedAt < NEGATIVE_CACHE_TTL_MS) {
    return null;
  }
  if (inflightAgyResolve) return inflightAgyResolve;

  inflightAgyResolve = (async () => {
    try {
      const staticCandidates = [];
      if (process.platform === 'win32') {
        if (DEFAULT_AGY_PATH) staticCandidates.push(DEFAULT_AGY_PATH);
      } else {
        const home = os.homedir();
        staticCandidates.push(
          path.join(home, '.local', 'bin', 'agy'),
          '/opt/homebrew/bin/agy',
          '/usr/local/bin/agy',
          '/Applications/Antigravity.app/Contents/Resources/app/bin/agy',
          '/Applications/Antigravity.app/Contents/MacOS/agy'
        );
      }
      for (const cand of staticCandidates) {
        try {
          await fs.promises.access(cand, fs.constants.X_OK);
          cachedAgyPath = cand;
          cachedAgyCheckedAt = Date.now();
          return cachedAgyPath;
        } catch {
          if (process.platform === 'win32') {
            try {
              await fs.promises.access(cand, fs.constants.F_OK);
              cachedAgyPath = cand;
              cachedAgyCheckedAt = Date.now();
              return cachedAgyPath;
            } catch {}
          }
        }
      }

      try {
        const lookupCmd = process.platform === 'win32' ? 'where.exe' : 'which';
        const { stdout } = await execFileAsync(lookupCmd, ['agy'], {
          encoding: 'utf8',
          timeout: 4000,
          maxBuffer: 16 * 1024,
          windowsHide: true
        });
        const candidates = String(stdout || '')
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const cand of candidates) {
          try {
            await fs.promises.access(cand, fs.constants.F_OK);
            cachedAgyPath = cand;
            cachedAgyCheckedAt = Date.now();
            return cachedAgyPath;
          } catch {}
        }
      } catch {
        // ignore
      }

      cachedAgyPath = null;
      cachedAgyCheckedAt = Date.now();
      return null;
    } finally {
      inflightAgyResolve = null;
    }
  })();

  return inflightAgyResolve;
}

async function listAgyModels() {
  const agyPath = await resolveAgyPath();
  return {
    available: Boolean(agyPath) || hasGeminiApiKey(),
    defaultModel: AGY_MODEL_ID,
    apiBackupAvailable: hasGeminiApiKey(),
    models: ALLOWED_MODELS
  };
}

function decodeJsonStringPrefix(raw = '') {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') return { text: out, closed: true };
    if (ch !== '\\') { out += ch; continue; }
    if (i + 1 >= raw.length) return { text: out, closed: false };
    const nx = raw[++i];
    if (nx === 'n') out += '\n';
    else if (nx === 'r') out += '\r';
    else if (nx === 't') out += '\t';
    else if (nx === '"' || nx === '\\' || nx === '/') out += nx;
    else if (nx === 'u') {
      const hex = raw.slice(i + 1, i + 5);
      if (hex.length < 4) return { text: out, closed: false };
      if (/^[0-9a-fA-F]{4}$/.test(hex)) out += String.fromCharCode(parseInt(hex, 16));
      i += 4;
    } else out += nx;
  }
  return { text: out, closed: false };
}

function extractReadableStreamPreview(raw = '', fields = ['headline', 'whyItMatters', 'benchmarkTakeaway']) {
  const s = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '');
  if (!s) return '';
  if (!s.startsWith('{') && !s.startsWith('[')) return s;
  const parts = [];
  for (const field of fields) {
    const re = new RegExp(`"${field}"\\s*:\\s*"`, 'g');
    let m;
    while ((m = re.exec(s)) !== null) {
      const dec = decodeJsonStringPrefix(s.slice(m.index + m[0].length));
      if (dec.text.trim()) parts.push(dec.text.trim());
      if (parts.length >= 4) break;
    }
    if (parts.length >= 4) break;
  }
  return parts.join('\n• ');
}

async function runAgyPrompt(prompt, timeoutSec = 120, model = '', onStream = null) {
  const chosenModel = normalizeModel(model);
  const runPromptFallback = async (isFallback) => {
    const out = await runGeminiApi({
      prompt,
      timeoutMs: (timeoutSec + 10) * 1000,
      isFallback,
      onDelta: typeof onStream === 'function'
        ? (_delta, full, ttftMs) => {
            const preview = extractReadableStreamPreview(full);
            if (preview) {
              try { onStream({ preview, ttftMs, rawLen: full.length }); } catch {}
            }
          }
        : null
    });
    return out.text;
  };

  if (isApiModel(chosenModel)) {
    return runPromptFallback(false);
  }

  const agyPath = await resolveAgyPath();
  if (!agyPath) {
    if (hasGeminiApiKey()) return runPromptFallback(true);
    throw new Error('Local agy.exe not found');
  }

  const useStream = typeof onStream === 'function';
  const args = [
    '--model', AGY_MODEL_ID,
    '--disable-slash-commands',
    '--output-format',
    useStream ? 'stream-json' : 'text',
    '--print-timeout',
    `${timeoutSec}s`,
    '-p',
    prompt
  ];

  const startedAt = Date.now();
  let firstTokenMs = null;
  let lastEmitAt = 0;

  try {
    return await new Promise((resolve, reject) => {
    const child = spawn(agyPath, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stdoutBuf = '';
    let streamText = '';
    let resultResponse = null;
    let stderr = '';
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

    const emitThrottled = (force = false) => {
      if (!useStream) return;
      const now = Date.now();
      if (!force && now - lastEmitAt < 40) return;
      lastEmitAt = now;
      const preview = extractReadableStreamPreview(streamText);
      if (preview) {
        try { onStream({ preview, ttftMs: firstTokenMs, rawLen: streamText.length }); } catch {}
      }
    };

    const handleStreamLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('{')) return;
      let obj;
      try { obj = JSON.parse(trimmed); } catch { return; }
      if (obj.event === 'step_update' && obj.step_update?.step_type === 'agent_response' && obj.step_update?.text_delta) {
        const isFirst = firstTokenMs === null;
        if (isFirst) firstTokenMs = Date.now() - startedAt;
        streamText += obj.step_update.text_delta;
        emitThrottled(isFirst);
      } else if (obj.event === 'result' && obj.result) {
        if (typeof obj.result.response === 'string') resultResponse = obj.result.response;
      }
    };

    const killTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killProcessTree(child);
      reject(new Error(`agy timed out after ${timeoutSec + 15}s`));
    }, (timeoutSec + 15) * 1000);

    child.stdout.on('data', (chunk) => {
      if (stdoutBytes >= MAX_STDOUT_BYTES) return;
      const str = chunk.toString('utf8');
      stdoutBytes += chunk.length;
      if (!useStream) {
        stdout += stdoutBytes > MAX_STDOUT_BYTES ? str.slice(0, Math.max(0, MAX_STDOUT_BYTES - (stdoutBytes - chunk.length))) : str;
        return;
      }
      stdoutBuf += str;
      let nl;
      while ((nl = stdoutBuf.indexOf('\n')) >= 0) {
        const line = stdoutBuf.slice(0, nl);
        stdoutBuf = stdoutBuf.slice(nl + 1);
        handleStreamLine(line);
      }
    });
    child.stderr.on('data', (chunk) => {
      if (stderrBytes >= MAX_STDERR_BYTES) return;
      const str = chunk.toString('utf8');
      stderrBytes += chunk.length;
      stderr += stderrBytes > MAX_STDERR_BYTES ? str.slice(0, Math.max(0, MAX_STDERR_BYTES - (stderrBytes - chunk.length))) : str;
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      reject(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      if (useStream) {
        if (stdoutBuf.trim()) handleStreamLine(stdoutBuf);
        emitThrottled(true);
        const finalOut = (resultResponse && resultResponse.trim()) ? resultResponse.trim() : streamText.trim();
        if (code !== 0 && !finalOut) {
          return reject(new Error(`agy exited with code ${code}: ${stderr.trim().slice(0, 300)}`));
        }
        return resolve(finalOut);
      }
      if (code !== 0 && !stdout.trim()) {
        return reject(new Error(`agy exited with code ${code}: ${stderr.trim().slice(0, 300)}`));
      }
      resolve(stdout.trim());
    });
  });
  } catch (err) {
    if (hasGeminiApiKey() && !isUserCancelError(err)) {
      return runPromptFallback(true);
    }
    throw err;
  }
}

function extractJSON(raw) {
  if (!raw || typeof raw !== 'string') {
    throw new Error('Empty agy response');
  }
  let cleaned = raw.trim();
  // Remove markdown code fences if present
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // Try direct parse first
  try {
    return JSON.parse(cleaned);
  } catch {
    // Extract outermost {...}
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first === -1 || last === -1 || last <= first) {
      throw new Error(`No JSON object found in agy output: ${cleaned.slice(0, 220)}`);
    }
    const slice = cleaned.slice(first, last + 1);
    return JSON.parse(slice);
  }
}

function normalizeCategory(cat) {
  const s = String(cat || '').trim();
  if (ALLOWED_CATEGORIES.has(s)) return s;
  const low = s.toLowerCase();
  if (low.includes('model') || low.includes('llm') || low.includes('ai')) return 'AI Models';
  if (low.includes('dev') || low.includes('tool') || low.includes('code') || low.includes('software')) return 'DevTools';
  if (low.includes('hard') || low.includes('chip') || low.includes('gpu')) return 'Hardware';
  if (low.includes('open')) return 'Open Source';
  if (low.includes('research') || low.includes('paper') || low.includes('science')) return 'Research';
  return 'Industry';
}

function fallbackSummarizeArticle(article) {
  const text = (article.bodyText || article.snippet || '').trim();
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);

  const whyItMatters =
    sentences[0]?.slice(0, 170) ||
    `Reported by ${article.source}: ${article.title}`;
  const bullets = sentences.slice(0, 3).map((s) => s.slice(0, 190));
  if (bullets.length === 0) {
    bullets.push(`Published on ${article.source}.`);
  }

  let category = 'Industry';
  const t = `${article.title} ${text}`.toLowerCase();
  if (/\b(open[- ]source|github|apache|mit license|weights)\b/.test(t)) category = 'Open Source';
  else if (/\b(gpu|nvidia|chip|silicon|tpu|hardware|data center)\b/.test(t)) category = 'Hardware';
  else if (/\b(paper|arxiv|study|benchmark|research)\b/.test(t)) category = 'Research';
  else if (/\b(cli|ide|sdk|framework|compiler|database|rust|python|agent)\b/.test(t)) category = 'DevTools';
  else if (/\b(gpt|claude|gemini|llama|mistral|deepseek|model|llm)\b/.test(t)) category = 'AI Models';

  return {
    id: article.id,
    title: article.title,
    url: article.url,
    hnUrl: article.hnUrl || null,
    source: article.source,
    sourceKey: article.sourceKey,
    publishedAt: article.publishedAt,
    points: article.points,
    comments: article.comments,
    imageUrl: article.imageUrl || null,
    category,
    signalScore: article.points && article.points > 250 ? 7 : 5,
    whyItMatters,
    bullets,
    summarizedBy: 'fallback',
    summarizedAt: new Date().toISOString()
  };
}

function buildBatchPrompt(articles) {
  const payload = articles.map((a) => ({
    id: a.id,
    title: a.title,
    source: a.source,
    hnPoints: a.points || undefined,
    excerpt: (a.bodyText || a.snippet || '').slice(0, 1200)
  }));

  const prompt = [
    'You are SignalDeck, a terse senior AI & systems intelligence editor.',
    'Analyze the tech/AI news articles below and return STRICT JSON ONLY (no markdown fences, no commentary).',
    'Schema:',
    '{"summaries":[{"id":"exact id","category":"AI Models|DevTools|Hardware|Open Source|Industry|Research","signalScore":1-10,"whyItMatters":"One punchy sentence explaining real impact (max 24 words).","bullets":["Fact-dense bullet 1 (max 26 words)","Fact-dense bullet 2 (max 26 words)","Fact-dense bullet 3 (max 26 words)"]}]}',
    'Scoring rubric: 9-10 = paradigm shift / major frontier release; 7-8 = notable launch, breakthrough, or big industry shift; 4-6 = interesting engineering/news; 1-3 = minor/noise.',
    'Articles:',
    JSON.stringify(payload)
  ].join('\n');

  // Safety cap to keep well under Windows command-line / prompt budget
  return prompt.slice(0, 11800);
}

async function summarizeArticles(articles, existingCacheNews = [], onProgress = () => {}, model = '') {
  const existingMap = new Map();
  for (const item of existingCacheNews || []) {
    if (item && item.id && item.summarizedBy === 'agy') {
      existingMap.set(item.id, item);
    }
  }

  const reused = [];
  const toSummarize = [];

  for (const a of articles) {
    if (existingMap.has(a.id)) {
      const prev = existingMap.get(a.id);
      reused.push({
        ...prev,
        imageUrl: a.imageUrl || prev.imageUrl || null,
        points: a.points ?? prev.points,
        comments: a.comments ?? prev.comments
      });
    } else {
      toSummarize.push(a);
    }
  }

  if (toSummarize.length === 0) {
    return {
      articles: reused.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
      newlySummarizedCount: 0,
      reusedCount: reused.length,
      fallbackCount: 0,
      errors: []
    };
  }

  const chunkSize = 5;
  const totalBatches = Math.ceil(toSummarize.length / chunkSize);
  const results = [];
  const errors = [];
  let newlySummarizedCount = 0;
  let fallbackCount = 0;

  for (let b = 0; b < totalBatches; b++) {
    const chunk = toSummarize.slice(b * chunkSize, (b + 1) * chunkSize);
    onProgress({
      phase: 'summarizing',
      message: `Antigravity summarizing batch ${b + 1}/${totalBatches} (${chunk.length} articles)...`,
      current: b + 1,
      total: totalBatches
    });

    try {
      const prompt = buildBatchPrompt(chunk);
      const raw = await runAgyPrompt(prompt, 120, model, ({ preview, ttftMs }) => {
        onProgress({
          phase: 'summarizing',
          message: `Antigravity summarizing batch ${b + 1}/${totalBatches} (${chunk.length} articles)...`,
          current: b + 1,
          total: totalBatches,
          streamKind: 'news',
          streamLabel: `Batch ${b + 1}/${totalBatches}`,
          streamText: preview.slice(0, 1000),
          streamTtftMs: ttftMs
        });
      });
      const parsed = extractJSON(raw);
      const map = new Map();
      if (Array.isArray(parsed.summaries)) {
        for (const s of parsed.summaries) {
          if (s && s.id) map.set(String(s.id), s);
        }
      }

      for (const a of chunk) {
        const s = map.get(a.id);
        if (s && s.whyItMatters && Array.isArray(s.bullets) && s.bullets.length > 0) {
          const score = Math.max(1, Math.min(10, Math.round(Number(s.signalScore) || 5)));
          results.push({
            id: a.id,
            title: a.title,
            url: a.url,
            hnUrl: a.hnUrl || null,
            source: a.source,
            sourceKey: a.sourceKey,
            publishedAt: a.publishedAt,
            points: a.points,
            comments: a.comments,
            imageUrl: a.imageUrl || null,
            category: normalizeCategory(s.category),
            signalScore: score,
            whyItMatters: String(s.whyItMatters).trim(),
            bullets: s.bullets.slice(0, 3).map((x) => String(x).trim()).filter(Boolean),
            summarizedBy: 'agy',
            summarizedAt: new Date().toISOString()
          });
          newlySummarizedCount++;
        } else {
          results.push(fallbackSummarizeArticle(a));
          fallbackCount++;
        }
      }
    } catch (err) {
      errors.push(`Batch ${b + 1}: ${err.message}`);
      for (const a of chunk) {
        results.push(fallbackSummarizeArticle(a));
        fallbackCount++;
      }
    }
  }

  const combined = [...reused, ...results].sort(
    (a, b) => (b.signalScore - a.signalScore) || (Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  );

  return {
    articles: combined,
    newlySummarizedCount,
    reusedCount: reused.length,
    fallbackCount,
    errors
  };
}

async function generateHourlyBrief(articles, benchmarks, onProgress = () => {}, model = '') {
  onProgress({ phase: 'briefing', message: 'Antigravity drafting Hourly Executive Brief...' });

  const topNews = [...(articles || [])]
    .sort((a, b) => (b.signalScore || 0) - (a.signalScore || 0))
    .slice(0, 8)
    .map((a) => ({
      title: a.title,
      source: a.source,
      score: a.signalScore,
      category: a.category,
      whyItMatters: a.whyItMatters
    }));

  const topAA = (benchmarks?.artificialAnalysis?.top10Intelligence || []).slice(0, 5).map((m) => ({
    rank: m.rank,
    model: m.shortName,
    creator: m.creator,
    intelligenceIndex: m.intelligenceIndex,
    outputSpeedTokPerSec: m.outputSpeed,
    blendedPricePer1M: m.blendedPrice,
    ttftSeconds: m.ttft
  }));

  const topArena = (benchmarks?.lmarena?.models || []).slice(0, 3).map((m) => ({
    rank: m.rank,
    model: m.model,
    org: m.orgLabel,
    elo: m.rating
  }));

  const speedKing = benchmarks?.artificialAnalysis?.top10Speed?.[0];

  const prompt = [
    'You are SignalDeck Mission Control. Write a razor-sharp hourly executive intelligence briefing.',
    'Return STRICT JSON ONLY (no markdown fences, no commentary):',
    '{"headline":"6-10 word editorial headline summarizing this hour","bullets":["Bullet 1: single sharpest takeaway (max 28 words)","Bullet 2: second key development (max 28 words)","Bullet 3: third key development (max 28 words)"],"benchmarkTakeaway":"1 concise sentence citing the Artificial Analysis intelligence, speed, and cost leaders right now."}',
    'Top News:',
    JSON.stringify(topNews),
    'Artificial Analysis Top 5 (Intelligence Index v5.1):',
    JSON.stringify(topAA),
    speedKing ? `Artificial Analysis Speed Leader: ${speedKing.shortName} at ${speedKing.outputSpeed} tok/s (IQ ${speedKing.intelligenceIndex})` : '',
    `Arena.ai Official (${benchmarks?.lmarena?.defaultBoard === 'styleControl' ? 'Style Control' : 'Raw'}, ${benchmarks?.lmarena?.snapshotDate || 'n/a'}) Top 3 Elo:`,
    JSON.stringify(topArena)
  ].filter(Boolean).join('\n');

  try {
    const raw = await runAgyPrompt(prompt.slice(0, 9000), 90, model, ({ preview, ttftMs }) => {
      onProgress({
        phase: 'briefing',
        message: 'Antigravity drafting Hourly Executive Brief...',
        streamKind: 'brief',
        streamLabel: 'Hourly Brief Draft',
        streamText: preview.slice(0, 1000),
        streamTtftMs: ttftMs
      });
    });
    const parsed = extractJSON(raw);
    if (parsed.headline && Array.isArray(parsed.bullets) && parsed.bullets.length > 0) {
      return {
        headline: String(parsed.headline).trim(),
        bullets: parsed.bullets.slice(0, 3).map((b) => String(b).trim()).filter(Boolean),
        benchmarkTakeaway: String(parsed.benchmarkTakeaway || '').trim(),
        generatedBy: 'agy',
        generatedAt: new Date().toISOString()
      };
    }
    throw new Error('Incomplete brief JSON from agy');
  } catch (err) {
    const leaderAA = topAA[0];
    const leaderArena = topArena[0];
    return {
      headline: topNews[0]?.title?.slice(0, 72) || 'AI & Systems Intelligence Update',
      bullets: topNews.slice(0, 3).map((n) => `${n.title} — ${n.whyItMatters}`),
      benchmarkTakeaway:
        leaderAA
          ? `${leaderAA.model} (${leaderAA.creator}) leads Artificial Analysis at ${leaderAA.intelligenceIndex} IQ (${leaderAA.blendedPrice !== null ? `$${leaderAA.blendedPrice}/1M` : 'n/a'})${speedKing ? `, while ${speedKing.shortName} hits ${speedKing.outputSpeed} tok/s` : ''}${leaderArena ? ` and ${leaderArena.model} tops LMArena at ${leaderArena.elo} Elo.` : '.'}`
          : 'Live benchmarks refreshed.',
      generatedBy: 'fallback',
      generatedAt: new Date().toISOString(),
      error: err.message
    };
  }
}

function buildScreenSnapshot(cache = {}, screenContext = {}) {
  const aa = cache?.benchmarks?.artificialAnalysis || {};
  const aaTop = (aa.top10Intelligence || []).slice(0, 10).map((m) =>
    `#${String(m.rank).padStart(2, '0')} ${m.shortName} [${m.creator}] IQ=${m.intelligenceIndex} | ${m.outputSpeed ?? 'n/a'} t/s | $${m.blendedPrice ?? 'n/a'}/1M | TTFT=${m.ttft ?? 'n/a'}s | ctx=${m.contextWindow ? Math.round(m.contextWindow / 1000) + 'K' : 'n/a'} | Code=${m.subScores?.frontierCode ?? 'n/a'}% | Term=${m.subScores?.terminalBench ?? 'n/a'}%`
  );
  const aaSpeed = (aa.top10Speed || []).slice(0, 3).map((m) =>
    `#${m.rank} ${m.shortName}: ${m.outputSpeed} t/s (IQ ${m.intelligenceIndex}, $${m.blendedPrice ?? 'n/a'}/1M)`
  );
  const aaValue = (aa.top10Value || []).slice(0, 3).map((m) =>
    `#${m.rank} ${m.shortName}: score ${m.valueScore} (IQ ${m.intelligenceIndex}, $${m.blendedPrice}/1M)`
  );
  const lmTop = (cache?.benchmarks?.lmarena?.models || []).slice(0, 8).map((m) =>
    `#${String(m.rank).padStart(2, '0')} ${m.model} [${m.orgLabel}] ${m.rating} Elo`
  );
  const crypto = (cache?.markets?.crypto || []).map((c) =>
    `${c.symbol} (${c.name}): $${c.price} | 24h=${c.change24h ?? 'n/a'}% | 7d=${c.change7d ?? 'n/a'}%`
  );
  const stocks = (cache?.markets?.stocks || []).map((s) =>
    `${s.symbol} (${s.name}): ${s.currency === 'EUR' ? '€' : '$'}${s.price} | 1d=${s.change1d ?? 'n/a'}% | 5d=${s.change5d ?? 'n/a'}%`
  );
  const brief = cache?.hourlyBrief
    ? `Headline: ${cache.hourlyBrief.headline}\nBullets: ${(cache.hourlyBrief.bullets || []).join(' | ')}\nWatch: ${cache.hourlyBrief.benchmarkTakeaway || ''}`
    : 'None';
  const epochDrops = (cache?.benchmarks?.epoch?.recentDrops || []).slice(0, 6).map((d) =>
    `${d.publicationDate || 'n/a'} | ${d.model} [${d.orgLabel}]${d.openWeights ? ' OPEN' : ''}`
  );
  const orDrops = [...(cache?.benchmarks?.openrouter?.models || [])]
    .sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0))
    .slice(0, 6)
    .map((m) =>
      `${m.createdAt ? m.createdAt.slice(0, 10) : 'n/a'} | ${m.name} [${m.provider}] ctx=${m.contextLength ? Math.round(m.contextLength / 1000) + 'K' : 'n/a'} $${m.blendedPer1M ?? 'n/a'}/1M`
    );
  const newsLines = (cache?.news || []).slice(0, 15).map((n, i) =>
    `[${i + 1}] (${n.signalScore}/10 · ${n.category} · ${n.source}) ${n.title}\n    Impact: ${n.whyItMatters}\n    Facts: ${(n.bullets || []).slice(0, 2).join('; ')}`
  );
  const nowPlaying = screenContext?.nowPlaying;
  const mediaLine = nowPlaying?.title
    ? `${nowPlaying.platformLabel || 'System Media'} (${nowPlaying.isPlaying ? 'PLAYING' : 'PAUSED'}): "${nowPlaying.title}"${nowPlaying.artist ? ` by ${nowPlaying.artist}` : ''}${nowPlaying.album ? ` [${nowPlaying.album}]` : ''}`
    : 'Nothing currently playing on system media';
  const ytRecent = (cache?.mediaFeeds?.videos || []).slice(0, 5).map((v) =>
    `${v.channel}: ${v.title}`
  );

  return [
    `Screen State: ${JSON.stringify(screenContext)}`,
    `Now Playing (Live Audio/Video):\n${mediaLine}`,
    ytRecent.length ? `Subscribed YouTube Radar (Latest):\n${ytRecent.join('\n')}` : '',
    `Artificial Analysis Top 10 (${aa.meta?.indexVersion || 'v5.1'}):\n${aaTop.join('\n') || 'n/a'}`,
    `AA Top 3 Speed: ${aaSpeed.join(' | ') || 'n/a'}`,
    `AA Top 3 Value: ${aaValue.join(' | ') || 'n/a'}`,
    `Arena.ai Official (${cache?.benchmarks?.lmarena?.defaultBoard === 'styleControl' ? 'Style Control' : 'Raw'}, ${cache?.benchmarks?.lmarena?.snapshotDate || 'n/a'}) Top 8 Elo:\n${lmTop.join('\n') || 'n/a'}`,
    `Release Ledger — Epoch AI Recent Drops:\n${epochDrops.join('\n') || 'n/a'}`,
    `Release Ledger — OpenRouter Newest Models:\n${orDrops.join('\n') || 'n/a'}`,
    `Crypto Markets:\n${crypto.join('\n') || 'n/a'}`,
    `Stock Markets:\n${stocks.join('\n') || 'n/a'}`,
    `Hourly Brief:\n${brief}`,
    `News Dispatches (${(cache?.news || []).length}):\n${newsLines.join('\n') || 'n/a'}`
  ].filter(Boolean).join('\n\n');
}

async function runAgyChat({ prompt, model = '', conversationId = '', webEnabled = true, timeoutSec = 180 }) {
  const agyPath = await resolveAgyPath();
  if (!agyPath) {
    throw new Error('Local agy.exe not found');
  }

  const mediaDir = ensureChatMediaDir();
  const args = [];
  const cleanModel = String(model || '').trim();
  if (cleanModel && cleanModel !== 'default' && isSafeModelId(cleanModel)) {
    args.push('--model', cleanModel);
  }
  if (webEnabled !== false) {
    args.push('--mode', 'auto');
  }
  args.push(
    '--output-format', 'json',
    '--disable-slash-commands',
    '--add-dir', mediaDir,
    '--print-timeout', `${timeoutSec}s`
  );
  if (conversationId && /^[a-zA-Z0-9-]{8,64}$/.test(String(conversationId))) {
    args.push('--conversation', String(conversationId));
  }
  // CRITICAL: keep -p <prompt> LAST
  args.push('-p', prompt);

  chatCancelled = false;
  return new Promise((resolve, reject) => {
    const child = spawn(agyPath, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    activeChatChild = child;

    let stdout = '';
    let stderr = '';
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

    const killTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      if (activeChatChild === child) activeChatChild = null;
      killProcessTree(child);
      reject(new Error(`Antigravity timed out after ${timeoutSec + 15}s`));
    }, (timeoutSec + 15) * 1000);

    child.stdout.on('data', (chunk) => {
      if (stdoutBytes >= MAX_STDOUT_BYTES) return;
      const str = chunk.toString('utf8');
      stdoutBytes += chunk.length;
      stdout += str;
    });
    child.stderr.on('data', (chunk) => {
      if (stderrBytes >= MAX_STDERR_BYTES) return;
      const str = chunk.toString('utf8');
      stderrBytes += chunk.length;
      stderr += str;
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      if (activeChatChild === child) activeChatChild = null;
      reject(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      if (activeChatChild === child) activeChatChild = null;
      if (chatCancelled) {
        return reject(new Error('Request cancelled.'));
      }
      if (code !== 0 && !stdout.trim()) {
        return reject(new Error(`agy exited with code ${code}: ${stderr.trim().slice(0, 300)}`));
      }
      try {
        const parsed = extractJSON(stdout);
        if (parsed.error) return reject(new Error(parsed.error));
        resolve(parsed);
      } catch {
        const raw = stdout.trim();
        if (!raw) return reject(new Error(stderr.trim().slice(0, 300) || 'Empty agy response'));
        resolve({ response: raw, conversation_id: conversationId || '' });
      }
    });
  });
}

async function runWarmChatTurn({ promptBuilder, model = '', conversationId = '', webEnabled = true, timeoutSec = 180, onEvent = null }) {
  const agyPath = await resolveAgyPath();
  if (!agyPath) {
    throw new Error('Local agy.exe not found');
  }
  const mediaDir = ensureChatMediaDir();
  const cleanModel = String(model || '').trim();
  const normModel = cleanModel && cleanModel !== 'default' && isSafeModelId(cleanModel) ? cleanModel : '';
  const normConv = conversationId && /^[a-zA-Z0-9-]{8,64}$/.test(String(conversationId)) ? String(conversationId) : '';
  const web = webEnabled !== false;

  if (chatWorker?.busy) {
    throw new Error('Antigravity is already answering a request. Click Stop first.');
  }

  chatCancelled = false;
  let w = chatWorker;
  if (needsWorkerRestart({ model: normModel, webEnabled: web, conversationId: normConv, mediaDir })) {
    onEvent?.({ event: 'status', phase: 'Starting local engine...' });
    w = startChatWorker({ agyPath, model: normModel, webEnabled: web, conversationId: normConv, mediaDir });
  }
  const wasWarm = Boolean(w.initDone);
  w.busy = true;
  const startedAt = Date.now();
  let firstTokenMs = null;

  try {
    if (!w.initDone) {
      onEvent?.({ event: 'status', phase: 'Warming Antigravity engine...' });
      await Promise.race([
        w.waitInit,
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out initializing local agy.exe worker.')), 20000))
      ]);
      if (w.initError) throw new Error(w.initError);
      if (chatCancelled || !isChatWorkerAlive(w)) throw new Error('Request cancelled.');
    }

    const isWarmFollowUp = w.turnCount > 0 && Boolean(w.convId);
    const prompt = promptBuilder({ isWarmFollowUp, conversationId: w.convId });
    const msg = JSON.stringify({ event: 'user', message: { role: 'user', content: prompt } }) + '\n';

    let textBuf = '';
    let returnedConv = w.convId || normConv;
    let finalResponse = null;

    await new Promise((resolve, reject) => {
      let settled = false;
      const done = (fn, val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        w.onLine = null;
        fn(val);
      };

      const timer = setTimeout(() => {
        killChatWorker();
        done(reject, new Error(`Antigravity timed out after ${timeoutSec}s`));
      }, timeoutSec * 1000);

      const processLine = (line, err) => {
        if (err) return done(reject, err);
        if (line === null) {
          if (chatCancelled) return done(reject, new Error('Request cancelled.'));
          return done(reject, new Error('Local agy.exe worker stopped unexpectedly.'));
        }
        let obj;
        try { obj = JSON.parse(line); } catch { return; }
        if (obj.event === 'step_update' && obj.step_update) {
          const su = obj.step_update;
          if (su.conversation_id) returnedConv = su.conversation_id;
          if (su.step_type === 'tool' && su.state === 'ACTIVE') {
            onEvent?.({ event: 'status', phase: formatToolPhase(su.tool_name), tool: su.tool_name, conversationId: returnedConv });
          } else if (su.step_type === 'agent_response' && su.text_delta) {
            if (firstTokenMs === null) firstTokenMs = Date.now() - startedAt;
            textBuf += su.text_delta;
            onEvent?.({ event: 'delta', text: su.text_delta });
          }
        } else if (obj.event === 'result' && obj.result) {
          const r = obj.result;
          if (r.conversation_id) returnedConv = r.conversation_id;
          if (String(r.status || '').toUpperCase() === 'ERROR' || r.error) {
            return done(reject, new Error(r.error || 'Local Antigravity returned an error.'));
          }
          finalResponse = r.response || '';
          return done(resolve);
        }
      };

      w.onLine = processLine;
      while (w.pendingLines.length && !settled) {
        processLine(w.pendingLines.shift());
      }
      if (!settled) {
        try {
          w.child.stdin.write(msg, 'utf8');
        } catch (writeErr) {
          return done(reject, writeErr);
        }
        onEvent?.({ event: 'status', phase: 'Thinking...', conversationId: returnedConv });
      }
    });

    if (chatWorker === w) {
      w.convId = returnedConv;
      w.turnCount += 1;
    }

    return {
      response: (finalResponse && finalResponse.trim()) ? finalResponse : textBuf,
      conversation_id: returnedConv,
      durationMs: Date.now() - startedAt,
      firstTokenMs,
      warm: wasWarm
    };
  } catch (err) {
    if (chatWorker === w) killChatWorker();
    throw err;
  } finally {
    w.busy = false;
  }
}

async function askScreenAssistant({
  question,
  history = [],
  screenContext = {},
  cache = {},
  model = '',
  conversationId = '',
  attachments = [],
  webEnabled = true,
  onEvent = null
}) {
  const cleanQuestion = String(question || '').trim();
  const validAttachments = Array.isArray(attachments)
    ? attachments.filter((a) => a && a.filename && getSafeMediaPath(a.filename))
    : [];
  if (!cleanQuestion && validAttachments.length === 0) {
    throw new Error('Question or attachment required');
  }

  const mediaDir = ensureChatMediaDir();
  const snapshot = buildScreenSnapshot(cache, screenContext);
  const attachLines = validAttachments.map((a) => {
    const absPath = getSafeMediaPath(a.filename);
    return `- ${a.name || a.filename} (${a.mimeType || 'file'}, ${Math.round((a.size || 0) / 1024)} KB): ${absPath}`;
  });
  const recentHistory = !conversationId
    ? (history || [])
        .slice(-6)
        .map((msg) => `${msg.role === 'assistant' ? 'ASSISTANT' : 'USER'}: ${String(msg.text || '').slice(0, 500)}`)
        .join('\n')
    : '';

  const promptBuilder = ({ isWarmFollowUp }) => {
    if (isWarmFollowUp) {
      return [
        `[Live SignalDeck snapshot — use only if relevant:]\n${snapshot.slice(0, 2200)}`,
        attachLines.length ? `[Attached files — call read_file if needed:]\n${attachLines.join('\n')}` : '',
        '',
        (cleanQuestion || 'Analyze the attached file(s).').slice(0, 2500)
      ].filter(Boolean).join('\n').slice(0, 5500);
    }

    const toolGuidance = webEnabled !== false
      ? `Tools enabled (web search, file reading, MCPs). Answer general questions directly with a quick search when needed—ignore SignalDeck snapshot unless relevant. Cite web sources as \`[Source](https://...)\`. If generating an image, save it into \`${mediaDir}\` and embed \`![alt](sdmedia://media/<filename>)\`.`
      : 'Snapshot-only mode: answer concisely from the SignalDeck snapshot and attached files without web search.';

    return [
      'You are SignalDeck Copilot. Format with crisp Markdown (no JSON). Be concise and direct.',
      toolGuidance,
      '',
      `SIGNALDECK SNAPSHOT (use only if relevant):\n${snapshot.slice(0, 5500)}`,
      attachLines.length ? `\nATTACHED FILES (call read_file if needed):\n${attachLines.join('\n')}` : '',
      recentHistory ? `\nRECENT CHAT:\n${recentHistory}` : '',
      '',
      `USER REQUEST:\n${(cleanQuestion || 'Analyze the attached file(s).').slice(0, 2500)}`
    ].filter(Boolean).join('\n').slice(0, 11500);
  };

  const chosenModel = normalizeModel(model);
  const runApiAsk = async (isFallback) => {
    const apiAttachments = validAttachments.map((a) => ({ ...a, path: getSafeMediaPath(a.filename) }));
    const ac = new AbortController();
    activeChatAbort = ac;
    try {
      const apiOut = await runGeminiApi({
        prompt: promptBuilder({ isWarmFollowUp: false }),
        attachments: apiAttachments,
        history,
        webEnabled: webEnabled !== false,
        timeoutMs: 180000,
        signal: ac.signal,
        isFallback,
        onStatus: (phase) => onEvent?.({ event: 'status', phase, conversationId }),
        onDelta: (delta) => onEvent?.({ event: 'delta', text: delta })
      });
      const harvestedApi = harvestMediaAndSources(apiOut.text || '');
      const mergedSources = [...harvestedApi.sources];
      for (const gs of apiOut.sources || []) {
        if (mergedSources.length >= 12) break;
        if (!mergedSources.some((x) => x.url === gs.url)) mergedSources.push(gs);
      }
      return {
        answer: harvestedApi.text.trim(),
        images: harvestedApi.images,
        sources: mergedSources,
        conversationId: conversationId || '',
        model: API_MODEL_ID,
        answeredAt: new Date().toISOString(),
        durationMs: apiOut.durationMs,
        firstTokenMs: apiOut.firstTokenMs,
        warm: true,
        webEnabled: webEnabled !== false,
        fallback: isFallback,
        engine: isFallback ? 'Gemini API (Helium Medium + Tools · fallback)' : 'Gemini API (Helium Medium + Tools)'
      };
    } finally {
      if (activeChatAbort === ac) activeChatAbort = null;
    }
  };

  if (isApiModel(chosenModel)) {
    chatCancelled = false;
    return runApiAsk(false);
  }

  let parsed;
  try {
    parsed = await runWarmChatTurn({
      promptBuilder,
      model: AGY_MODEL_ID,
      conversationId,
      webEnabled,
      timeoutSec: 180,
      onEvent
    });
  } catch (err) {
    if (!chatCancelled && !isUserCancelError(err) && hasGeminiApiKey()) {
      return runApiAsk(true);
    }
    throw err;
  }

  const harvested = harvestMediaAndSources(parsed.response || '');
  const answer = harvested.text.trim();
  if (!answer && harvested.images.length === 0) {
    throw new Error('Local Antigravity returned an empty response');
  }
  return {
    answer,
    images: harvested.images,
    sources: harvested.sources,
    conversationId: parsed.conversation_id || conversationId || '',
    model: AGY_MODEL_ID,
    answeredAt: new Date().toISOString(),
    durationMs: parsed.durationMs,
    firstTokenMs: parsed.firstTokenMs,
    warm: parsed.warm,
    webEnabled: webEnabled !== false,
    engine: webEnabled !== false ? 'Local Antigravity (Full + Web)' : 'Local Antigravity (Snapshot)'
  };
}

module.exports = {
  DEFAULT_AGY_PATH,
  CHAT_MEDIA_DIR,
  EXT_TO_MIME,
  resolveAgyPath,
  readDefaultAgyModel,
  listAgyModels,
  runAgyPrompt,
  runAgyChat,
  extractJSON,
  summarizeArticles,
  generateHourlyBrief,
  askScreenAssistant,
  warmChatWorker,
  shutdownChatWorker,
  saveChatAttachment,
  getSafeMediaPath,
  cancelActiveChat
};
