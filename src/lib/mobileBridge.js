import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { StatusBar, Style } from '@capacitor/status-bar';
import { nativeFetchJson, nativeFetchText } from './mobileHttp';
import { buildProxyHeaders, isHardwareVault, isOpenAiGatewayUrl, readVaultSecret, writeVaultSecret } from './secureVault';

const STORAGE_DATA = 'sd-mobile-data-v2';
const STORAGE_CONFIG = 'sd-mobile-config-v2';
const STORAGE_BOOKMARKS = 'sd-mobile-bookmarks-v1';
const STORAGE_DISMISSED = 'sd-mobile-dismissed-v1';
const STORAGE_FEEDS = 'sd-mobile-ytfeeds-v1';
const STORAGE_AI_SETTINGS = 'sd-mobile-ai-settings-v1';

const DEFAULT_CONFIG = {
  theme: 'broadsheet',
  aiModel: 'gemini-api:gemini-4-helium-medium',
  workspaceView: 'cockpit',
  refreshIntervalMinutes: 60,
  autoRefreshEnabled: true,
  notificationsEnabled: true,
  alwaysOnTop: false,
  widgets: {
    media: true,
    briefing: true,
    artificialAnalysis: true,
    markets: true,
    lmarena: true,
    news: true,
    modelDrops: true,
  },
  media: {
    activeTab: 'ytmusic',
    dockSide: 'right',
    dockWidth: 468,
    collapsed: true,
    expanded: false,
    ytmMode: 'app',
    ytMode: 'feed',
    spotifyMode: 'embed',
    lastSpotifyEmbed: '',
    lastYtMusicId: 'rFZHOHl-L8A',
    lastYtMusicUrl: 'https://music.youtube.com/',
    lastYoutubeUrl: 'https://www.youtube.com/',
    showTicker: true,
    savedSpotify: [],
    savedYtMusic: [],
    customYoutubeChannels: [],
  },
  floatingWidgets: {
    benchmarks: { enabled: false, opacity: 0.96 },
    news: { enabled: false, opacity: 0.96 },
    markets: { enabled: false, opacity: 0.96 },
    media: { enabled: false, opacity: 0.96 },
  },
};

const AI_MODELS = [
  { id: 'gemini-api:gemini-4-helium-medium', label: 'Gemini Helium (Medium) · API Backup' },
];

const DEFAULT_SPOTIFY_PRESETS = [
  { id: '37i9dQZF1DX5trt9i14X7j', type: 'playlist', title: 'Coding Mode', subtitle: 'Spotify Editorial', url: 'https://open.spotify.com/playlist/37i9dQZF1DX5trt9i14X7j', embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX5trt9i14X7j?utm_source=generator&theme=0', builtin: true },
  { id: '37i9dQZF1DWZeKCadgRdKQ', type: 'playlist', title: 'Deep Focus', subtitle: 'Ambient & Post-Rock', url: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ', embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0', builtin: true },
  { id: '37i9dQZF1DWWQRwui0ExPn', type: 'playlist', title: 'lofi beats', subtitle: 'Chill Beats', url: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn', embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0', builtin: true },
  { id: '37i9dQZF1DX8NTLI2TtZa6', type: 'playlist', title: 'Intense Studying', subtitle: 'Classical Focus', url: 'https://open.spotify.com/playlist/37i9dQZF1DX8NTLI2TtZa6', embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX8NTLI2TtZa6?utm_source=generator&theme=0', builtin: true },
  { id: '37i9dQZF1DX0SM0LYsmbMT', type: 'playlist', title: 'Jazz Vibes', subtitle: 'Late-Night Instrumentals', url: 'https://open.spotify.com/playlist/37i9dQZF1DX0SM0LYsmbMT', embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX0SM0LYsmbMT?utm_source=generator&theme=0', builtin: true },
  { id: '37i9dQZF1DX4sWSpwq3LiO', type: 'playlist', title: 'Peaceful Piano', subtitle: 'Soft Keys', url: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO', embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0', builtin: true },
];

const DEFAULT_YTM_STATIONS = [
  { videoId: 'rFZHOHl-L8A', title: 'lofi hip hop radio — beats to relax/study', artist: 'Lofi Girl', duration: 'LIVE', isLive: true, thumbnail: 'https://i.ytimg.com/vi/rFZHOHl-L8A/mqdefault.jpg', url: 'https://music.youtube.com/watch?v=rFZHOHl-L8A', builtin: true },
  { videoId: '4xDzrJKXOOY', title: 'synthwave radio — beats to chill/game', artist: 'Lofi Girl', duration: 'LIVE', isLive: true, thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/mqdefault.jpg', url: 'https://music.youtube.com/watch?v=4xDzrJKXOOY', builtin: true },
  { videoId: 'lTRiuFIWV54', title: '1 A.M Study Session [lofi hip hop]', artist: 'Lofi Girl', duration: '1:01:14', isLive: false, thumbnail: 'https://i.ytimg.com/vi/lTRiuFIWV54/mqdefault.jpg', url: 'https://music.youtube.com/watch?v=lTRiuFIWV54', builtin: true },
  { videoId: 'fXurOgqIINI', title: 'Deep Work Music — Block Distractions', artist: 'Work Zone Music', duration: 'MIX', isLive: false, thumbnail: 'https://i.ytimg.com/vi/fXurOgqIINI/mqdefault.jpg', url: 'https://music.youtube.com/watch?v=fXurOgqIINI', builtin: true },
];

const DEFAULT_YOUTUBE_CHANNELS = [
  { id: 'UCsBjURrPoezykLs9EqgamOA', name: 'Fireship', category: 'AI / TECH', builtin: true },
  { id: 'UCbfYPyITQ-7l4upoX8nvctg', name: 'Two Minute Papers', category: 'AI / TECH', builtin: true },
  { id: 'UCNJ1Ymd5yFuUPtn21xtRbbw', name: 'AI Explained', category: 'AI / TECH', builtin: true },
  { id: 'UCawZsQWqfGSbCI5yjkdVkTA', name: 'Matthew Berman', category: 'AI / TECH', builtin: true },
  { id: 'UCYO_jab_esuFRV4b17AJtAw', name: '3Blue1Brown', category: 'AI / TECH', builtin: true },
  { id: 'UCXUPKJO5MZQN11PqgIvyuvQ', name: 'Andrej Karpathy', category: 'AI / TECH', builtin: true },
  { id: 'UC9-y-6csu5WGm29I7JiwpnA', name: 'Computerphile', category: 'AI / TECH', builtin: true },
  { id: 'UCSJ4gkVC6NrvII8umztf0Ow', name: 'Lofi Girl', category: 'MUSIC', builtin: true },
];

const CRYPTO_IDS = ['bitcoin', 'ethereum', 'solana', 'ripple'];
const CRYPTO_META = {
  bitcoin: { symbol: 'BTC', name: 'Bitcoin', pair: 'BTCUSDT', logoUrl: 'https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png?1696501400' },
  ethereum: { symbol: 'ETH', name: 'Ethereum', pair: 'ETHUSDT', logoUrl: 'https://coin-images.coingecko.com/coins/images/279/large/ethereum.png?1696501628' },
  solana: { symbol: 'SOL', name: 'Solana', pair: 'SOLUSDT', logoUrl: 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png?1718769756' },
  ripple: { symbol: 'XRP', name: 'XRP', pair: 'XRPUSDT', logoUrl: 'https://coin-images.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png?1696501442' },
};

const TECH_STOCKS = [
  { symbol: 'NVDA', name: 'Nvidia', domain: 'nvidia.com' },
  { symbol: 'AAPL', name: 'Apple', domain: 'apple.com' },
  { symbol: 'MSFT', name: 'Microsoft', domain: 'microsoft.com' },
  { symbol: 'GOOGL', name: 'Alphabet', domain: 'abc.xyz' },
  { symbol: 'AMZN', name: 'Amazon', domain: 'amazon.com' },
  { symbol: 'META', name: 'Meta', domain: 'meta.com' },
  { symbol: 'AMD', name: 'AMD', domain: 'amd.com' },
  { symbol: 'TSLA', name: 'Tesla', domain: 'tesla.com' },
  { symbol: 'AVGO', name: 'Broadcom', domain: 'broadcom.com' },
  { symbol: 'TSM', name: 'TSMC', domain: 'tsmc.com' },
  { symbol: 'ANT', name: 'Anthropic', domain: 'anthropic.com', logoUrl: 'https://artificialanalysis.ai/img/logos/anthropic.svg' },
  { symbol: 'ALV.DE', name: 'Allianz SE', domain: 'allianz.com' },
  { symbol: 'SIE.DE', name: 'Siemens AG', domain: 'siemens.com' },
  { symbol: 'SAP.DE', name: 'SAP SE', domain: 'sap.com' },
];

const NEWS_FEEDS = [
  { key: 'hn', name: 'Hacker News', type: 'hn_rss', url: 'https://news.ycombinator.com/rss' },
  { key: 'techcrunch', name: 'TechCrunch AI', type: 'rss', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { key: 'verge', name: 'The Verge AI', type: 'atom', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml' },
  { key: 'ars', name: 'Ars Technica', type: 'rss', url: 'https://feeds.arstechnica.com/arstechnica/technology-lab' },
  { key: 'simon', name: 'Simon Willison', type: 'atom', url: 'https://simonwillison.net/atom/everything/' },
];

const YTM_FILTER_PARAMS = {
  songs: 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D',
  videos: 'EgWKAQIQAWoKEAMQBBAJEAoQBQ%3D%3D',
  albums: 'EgWKAQIYAWoKEAMQBBAJEAoQBQ%3D%3D',
  playlists: 'EgWKAQIoAWoKEAMQBBAJEAoQBQ%3D%3D',
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

export function getMobileAiSettings() {
  const saved = readJson(STORAGE_AI_SETTINGS, {});
  const apiKey = readVaultSecret('sig_gemini_api_key', saved.geminiApiKey);
  const proxyToken = readVaultSecret('sig_ai_proxy_token', saved.aiProxyToken);
  if (isHardwareVault() && (saved.geminiApiKey || saved.aiProxyToken)) {
    writeJson(STORAGE_AI_SETTINGS, { ...saved, geminiApiKey: '', aiProxyToken: '' });
  }
  return {
    aiProxyUrl: '',
    gatewayModel: 'gemini/gemini-helium',
    ...saved,
    geminiApiKey: apiKey,
    aiProxyToken: proxyToken,
    model: 'gemini-4-helium',
  };
}

export function saveMobileAiSettings(patch) {
  const next = { ...getMobileAiSettings(), ...patch, model: 'gemini-4-helium' };
  const storedInVaultKey = writeVaultSecret('sig_gemini_api_key', next.geminiApiKey);
  const storedInVaultTok = writeVaultSecret('sig_ai_proxy_token', next.aiProxyToken);
  writeJson(STORAGE_AI_SETTINGS, {
    ...next,
    geminiApiKey: storedInVaultKey ? '' : next.geminiApiKey,
    aiProxyToken: storedInVaultTok ? '' : next.aiProxyToken,
  });
  return next;
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…').replace(/&rsquo;|&lsquo;/g, "'").replace(/&rdquo;|&ldquo;/g, '"');
}

function stripHtml(html) {
  if (!html) return '';
  return decodeEntities(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]).trim() : '';
}

function extractAtomLink(block) {
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i)
    || block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i)
    || block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return alt ? decodeEntities(alt[1]).trim() : '';
}

function extractFeedImage(block, baseUrl) {
  const m = block.match(/<media:(?:content|thumbnail)[^>]*url=["']([^"']+)["'][^>]*\/?>/i)
    || block.match(/<enclosure[^>]*type=["']image\/[^"']+["'][^>]*url=["']([^"']+)["'][^>]*\/?>/i)
    || decodeEntities(block).match(/<img[^>]*src=["']([^"']+)["'][^>]*>/i);
  if (!m) return null;
  const raw = decodeEntities(m[1]).trim();
  if (!raw || /^data:|\.svg(\?|$)|1x1|pixel/i.test(raw)) return null;
  try {
    const resolved = baseUrl ? new URL(raw, baseUrl).toString() : raw;
    return /^https?:\/\//i.test(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

function toFinite(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}
const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const numOrNull = (val, dec = 1) => {
  const n = toFinite(val);
  if (n === null) return null;
  const f = Math.pow(10, dec);
  return Math.round(n * f) / f;
};
const pctOrNull = (val) => {
  const n = toFinite(val);
  if (n === null) return null;
  return round1(n <= 1.01 ? n * 100 : n);
};

function normalizeOrg(rawOrg) {
  const s = (rawOrg || '').toLowerCase().trim();
  if (!s) return 'Other';
  if (s.includes('google') || s.includes('deepmind')) return 'Google';
  if (s.includes('openai')) return 'OpenAI';
  if (s.includes('anthropic')) return 'Anthropic';
  if (s.includes('xai') || s.includes('x.ai')) return 'xAI';
  if (s.includes('deepseek')) return 'DeepSeek';
  if (s.includes('meta')) return 'Meta';
  if (s.includes('alibaba') || s.includes('qwen')) return 'Alibaba';
  if (s.includes('mistral')) return 'Mistral';
  if (s.includes('moonshot') || s.includes('kimi')) return 'Moonshot';
  if (s.includes('z.ai') || s.includes('zhipu') || s.includes('zai')) return 'Zhipu';
  if (s.includes('minimax')) return 'MiniMax';
  if (s.includes('nvidia')) return 'Nvidia';
  if (s.includes('microsoft')) return 'Microsoft';
  if (s.includes('amazon')) return 'Amazon';
  if (s.includes('cohere')) return 'Cohere';
  return rawOrg.split(',')[0].trim();
}

function downsample(values, targetLen = 24) {
  const clean = (values || []).filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (clean.length <= targetLen) return clean.map((v) => Number(v.toPrecision(6)));
  const out = [];
  const step = (clean.length - 1) / (targetLen - 1);
  for (let i = 0; i < targetLen; i++) out.push(Number(clean[Math.round(i * step)].toPrecision(6)));
  return out;
}

function extractJsonArray(text, startIndex) {
  let depth = 0, inStr = false, esc = false;
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) return text.slice(startIndex, i + 1);
      }
    }
  }
  return null;
}

async function fetchArtificialAnalysis() {
  const res = await nativeFetchText('https://artificialanalysis.ai/leaderboards/models', { timeoutMs: 28000 });
  if (!res.ok) throw new Error(`AA HTTP ${res.status}`);
  const chunks = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let match;
  while ((match = re.exec(res.text)) !== null) {
    try { chunks.push(JSON.parse('"' + match[1] + '"')); } catch {}
  }
  const full = chunks.join('\n');
  let searchPos = 0, rawModels = null;
  while ((searchPos = full.indexOf('"modelCreatorName"', searchPos)) !== -1) {
    const start = full.lastIndexOf('[{"id":', searchPos);
    if (start >= 0) {
      const jsonStr = extractJsonArray(full, start);
      if (jsonStr) {
        try {
          const parsed = JSON.parse(jsonStr);
          if (Array.isArray(parsed) && parsed.length >= 20 && parsed.some((x) => toFinite(x?.intelligenceIndex) !== null)) {
            rawModels = parsed;
            break;
          }
        } catch {}
      }
    }
    searchPos += 20;
  }
  if (!rawModels) throw new Error('AA RSC models payload not found');
  const verMatch = full.match(/Intelligence Index (v\d+(?:\.\d+)*)/);
  const indexVersion = verMatch ? `Intelligence Index ${verMatch[1]}` : 'Intelligence Index v5.1';
  const normalized = rawModels
    .filter((m) => m && !m.deprecated && toFinite(m.intelligenceIndex) !== null)
    .map((m) => {
      const iq = round1(Number(m.intelligenceIndex));
      const priceInput = numOrNull(m.price1mInputTokens, 3);
      const priceOutput = numOrNull(m.price1mOutputTokens, 3);
      const blendedPrice = priceInput !== null && priceOutput !== null ? round2((3 * priceInput + priceOutput) / 4) : null;
      const ttftRaw = toFinite(m.timeToFirstAnswerToken ?? m.timeToFirstToken);
      const timePerTaskSec = toFinite(m.intelligenceIndexTimePerTask);
      const outputSpeed = numOrNull(m.outputSpeed, 1);
      const creatorRaw = m.modelCreatorName || 'Unknown';
      return {
        id: String(m.id || m.shortName || m.name),
        name: String(m.name || m.shortName || 'Unknown'),
        shortName: String(m.shortName || m.name || 'Unknown'),
        releaseSlug: String(m.release?.slug || m.shortName || m.name),
        releaseName: String(m.release?.name || m.shortName || m.name),
        creator: creatorRaw,
        orgLabel: normalizeOrg(creatorRaw),
        creatorColor: m.modelCreatorColor || '#FF4D1C',
        creatorLogo: m.modelCreatorLogo ? (m.modelCreatorLogo.startsWith('http') ? m.modelCreatorLogo : `https://artificialanalysis.ai${m.modelCreatorLogo}`) : null,
        intelligenceIndex: iq,
        omniscience: numOrNull(m.omniscience, 1),
        outputSpeed: outputSpeed !== null && outputSpeed > 0 ? outputSpeed : null,
        ttft: ttftRaw !== null && ttftRaw > 0 ? round1(ttftRaw) : null,
        priceInput,
        priceOutput,
        blendedPrice,
        valueScore: blendedPrice !== null && blendedPrice > 0 ? round1(iq / Math.sqrt(blendedPrice)) : null,
        costPerTask: numOrNull(m.intelligenceIndexCostPerTask, 2),
        timePerTaskMin: timePerTaskSec !== null && timePerTaskSec > 0 ? round1(timePerTaskSec / 60) : null,
        contextWindow: numOrNull(m.contextWindowTokens, 0),
        isReasoning: Boolean(m.isReasoning),
        isOpenWeights: Boolean(m.isOpenWeights),
        priceClass: m.priceClass || null,
        subScores: {
          frontierCode: pctOrNull(m.scores?.['frontiercode-2-0']),
          terminalBench: pctOrNull(m.scores?.['terminalbench-4-1']),
          hleDiamond: pctOrNull(m.scores?.['hle-diamond']),
          frontierPhysics: pctOrNull(m.scores?.['frontierphysics']),
          automationBench: pctOrNull(m.scores?.['automationbench-aa']),
          gdpVal: numOrNull(m.scores?.['gdpval-aa-normalized'], 0),
        },
      };
    })
    .sort((a, b) => b.intelligenceIndex - a.intelligenceIndex);

  const familyMap = new Map();
  for (const m of normalized) {
    const key = m.releaseSlug.toLowerCase();
    if (!familyMap.has(key) || m.intelligenceIndex > familyMap.get(key).intelligenceIndex) familyMap.set(key, m);
  }
  const byFamily = Array.from(familyMap.values()).sort((a, b) => b.intelligenceIndex - a.intelligenceIndex);
  const pool = normalized.filter((m) => m.intelligenceIndex >= 35).length >= 15
    ? normalized.filter((m) => m.intelligenceIndex >= 35) : normalized;
  const withRanks = (arr) => arr.map((m, i) => ({ ...m, rank: i + 1 }));
  const scatterBase = byFamily.filter((m) => (m.blendedPrice > 0) || (m.outputSpeed > 0)).slice(0, 35);
  const paretoCostSet = new Set();
  let maxIqCost = -Infinity;
  for (const m of [...scatterBase].filter((x) => x.blendedPrice > 0).sort((a, b) => a.blendedPrice - b.blendedPrice || b.intelligenceIndex - a.intelligenceIndex)) {
    if (m.intelligenceIndex > maxIqCost) { maxIqCost = m.intelligenceIndex; paretoCostSet.add(m.id); }
  }
  const paretoSpeedSet = new Set();
  let maxIqSpeed = -Infinity;
  for (const m of [...scatterBase].filter((x) => x.outputSpeed > 0).sort((a, b) => b.outputSpeed - a.outputSpeed || b.intelligenceIndex - a.intelligenceIndex)) {
    if (m.intelligenceIndex > maxIqSpeed) { maxIqSpeed = m.intelligenceIndex; paretoSpeedSet.add(m.id); }
  }
  return {
    meta: { source: 'Artificial Analysis', url: 'https://artificialanalysis.ai/leaderboards/models', indexVersion, totalModels: normalized.length, totalFamilies: byFamily.length, fetchedAt: new Date().toISOString() },
    top10Intelligence: withRanks(normalized.slice(0, 10)),
    top10Families: withRanks(byFamily.slice(0, 10)),
    top10Speed: withRanks(pool.filter((m) => m.outputSpeed > 0).sort((a, b) => b.outputSpeed - a.outputSpeed).slice(0, 10)),
    top10Value: withRanks(pool.filter((m) => m.valueScore > 0).sort((a, b) => b.valueScore - a.valueScore).slice(0, 10)),
    top10Cost: withRanks(pool.filter((m) => m.blendedPrice > 0).sort((a, b) => a.blendedPrice - b.blendedPrice).slice(0, 10)),
    top10Latency: withRanks(pool.filter((m) => m.ttft > 0).sort((a, b) => a.ttft - b.ttft).slice(0, 10)),
    scatterModels: scatterBase.map((m) => ({ ...m, isParetoCost: paretoCostSet.has(m.id), isParetoSpeed: paretoSpeedSet.has(m.id) })),
    models: withRanks(normalized).slice(0, 80),
  };
}

async function fetchArenaBoard(config, label) {
  const where = encodeURIComponent(`"category"='overall'`);
  const base = `https://datasets-server.huggingface.co/filter?dataset=lmarena-ai%2Fleaderboard-dataset&config=${encodeURIComponent(config)}&split=latest&where=${where}`;
  const first = await nativeFetchJson(`${base}&offset=0&length=100`, { timeoutMs: 20000 });
  const rows = (first.rows || []).map((x) => x.row).filter((r) => r && r.model_name && toFinite(r.rating) !== null);
  const dates = Array.from(new Set(rows.map((r) => String(r.leaderboard_publish_date || '').trim()).filter(Boolean))).sort();
  const latestDate = dates[dates.length - 1] || null;
  const filtered = latestDate ? rows.filter((r) => String(r.leaderboard_publish_date || '').trim() === latestDate) : rows;
  const models = filtered.map((r) => {
    const rating = toFinite(r.rating);
    const lo = toFinite(r.rating_lower);
    const hi = toFinite(r.rating_upper);
    return {
      date: latestDate,
      model: String(r.model_name).trim(),
      organization: String(r.organization || '').trim(),
      orgLabel: normalizeOrg(r.organization),
      license: String(r.license || 'Unknown').trim(),
      rating: round1(rating),
      ratingLower: lo !== null ? round1(lo) : null,
      ratingUpper: hi !== null ? round1(hi) : null,
      ci: lo !== null && hi !== null ? round1((hi - lo) / 2) : null,
      votes: Math.round(toFinite(r.vote_count) || 0),
      rank: Math.round(toFinite(r.rank) || 0),
      deltaRating: null, deltaRank: null, isNew: false,
    };
  }).sort((a, b) => b.rating - a.rating).map((m, i) => ({ ...m, rank: m.rank > 0 ? m.rank : i + 1 })).slice(0, 60);
  return { config, label, snapshotDate: latestDate, previousDate: null, totalModels: filtered.length, models };
}

async function fetchLMArena() {
  const [styleRes, rawRes] = await Promise.allSettled([
    fetchArenaBoard('text_style_control', 'Style Control'),
    fetchArenaBoard('text', 'Raw Elo'),
  ]);
  const styleControl = styleRes.status === 'fulfilled' ? styleRes.value : null;
  const raw = rawRes.status === 'fulfilled' ? rawRes.value : null;
  const primary = styleControl || raw;
  if (!primary) throw new Error('Arena.ai fetch failed');
  return {
    sourceId: 'lmarena-ai/leaderboard-dataset', source: 'Arena.ai (Official)',
    sourceUrl: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
    defaultBoard: styleControl ? 'styleControl' : 'raw',
    snapshotDate: primary.snapshotDate, previousDate: null, totalModels: primary.totalModels,
    models: primary.models, boards: { ...(styleControl ? { styleControl } : {}), ...(raw ? { raw } : {}) },
  };
}

async function fetchOpenRouter() {
  const json = await nativeFetchJson('https://openrouter.ai/api/v1/models', { timeoutMs: 22000 });
  const models = (json.data || [])
    .filter((m) => m?.id && !String(m.id).startsWith('~'))
    .map((m) => {
      const p = toFinite(m.pricing?.prompt);
      const c = toFinite(m.pricing?.completion);
      const inp = p !== null && p >= 0 ? p * 1e6 : null;
      const out = c !== null && c >= 0 ? c * 1e6 : null;
      const blended = inp !== null && out !== null ? Math.round(((inp * 3 + out) / 4) * 10000) / 10000 : null;
      const createdTs = toFinite(m.created) ? Number(m.created) * 1000 : 0;
      const providerSlug = String(m.id).split('/')[0] || '';
      return {
        id: m.id, slug: m.canonical_slug || m.id, name: m.name || m.id,
        provider: normalizeOrg(providerSlug), providerSlug,
        contextLength: toFinite(m.context_length) || 0,
        inputPer1M: inp !== null ? Math.round(inp * 10000) / 10000 : null,
        outputPer1M: out !== null ? Math.round(out * 10000) / 10000 : null,
        blendedPer1M: blended, isOpenWeight: Boolean(m.is_open_weight), isFree: blended === 0,
        createdAt: createdTs ? new Date(createdTs).toISOString() : null, createdTs,
      };
    })
    .sort((a, b) => b.createdTs - a.createdTs)
    .slice(0, 30);
  return {
    source: 'OpenRouter API', sourceUrl: 'https://openrouter.ai/models',
    latestDate: models[0]?.createdAt ? models[0].createdAt.slice(0, 10) : null,
    totalModels: (json.data || []).length, distinctModels: models.length, models,
  };
}

async function fetchSingleStock(entry) {
  let json = null;
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      json = await nativeFetchJson(`https://${host}/v8/finance/chart/${encodeURIComponent(entry.symbol)}?range=5d&interval=1h`, { timeoutMs: 10000 });
      if (json?.chart?.result?.[0]) break;
    } catch {}
  }
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`no chart for ${entry.symbol}`);
  const meta = result.meta || {};
  const closes = (result.indicators?.quote?.[0]?.close || []).map(toFinite).filter((v) => v !== null && v > 0);
  const price = toFinite(meta.regularMarketPrice) ?? (closes.length ? closes[closes.length - 1] : null);
  if (price === null) throw new Error(`no price for ${entry.symbol}`);
  const base5d = toFinite(meta.chartPreviousClose) || closes[0];
  const change5d = base5d > 0 ? round2(((price - base5d) / base5d) * 100) : null;
  const prev = toFinite(meta.previousClose);
  const change1d = prev && prev > 0 && prev !== toFinite(meta.chartPreviousClose)
    ? round2(((price - prev) / prev) * 100) : change5d;
  return {
    symbol: entry.symbol, name: entry.name, price: round2(price), change1d, change5d,
    dayHigh: round2(toFinite(meta.regularMarketDayHigh) ?? price),
    dayLow: round2(toFinite(meta.regularMarketDayLow) ?? price),
    volume: toFinite(meta.regularMarketVolume), currency: meta.currency || 'USD',
    logoUrl: entry.logoUrl || `https://assets.parqet.com/logos/symbol/${encodeURIComponent(entry.symbol)}?format=png`,
    fallbackLogoUrl: `https://www.google.com/s2/favicons?domain=${entry.domain}&sz=128`,
    sparkline: downsample(closes, 24),
  };
}

async function fetchMarkets() {
  const errors = [];
  let crypto = [];
  try {
    const cg = await nativeFetchJson(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${CRYPTO_IDS.join(',')}&sparkline=true&price_change_percentage=24h,7d`, { timeoutMs: 12000 });
    const byId = new Map((cg || []).map((c) => [c.id, c]));
    crypto = CRYPTO_IDS.map((id) => {
      const c = byId.get(id); if (!c) return null;
      return {
        id: c.id, symbol: CRYPTO_META[id].symbol, name: c.name || CRYPTO_META[id].name,
        price: toFinite(c.current_price), change24h: round2(toFinite(c.price_change_percentage_24h) ?? 0),
        change7d: round2(toFinite(c.price_change_percentage_7d_in_currency) ?? 0),
        marketCap: toFinite(c.market_cap), volume24h: toFinite(c.total_volume),
        high24h: toFinite(c.high_24h), low24h: toFinite(c.low_24h),
        logoUrl: c.image || CRYPTO_META[id].logoUrl, sparkline: downsample(c.sparkline_in_7d?.price || [], 24), source: 'coingecko',
      };
    }).filter(Boolean);
  } catch (e) {
    errors.push(`CG:${e.message}`);
    try {
      const symbolsParam = encodeURIComponent(JSON.stringify(CRYPTO_IDS.map((id) => CRYPTO_META[id].pair)));
      const b = await nativeFetchJson(`https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`, { timeoutMs: 10000 });
      const byPair = new Map((b || []).map((d) => [d.symbol, d]));
      crypto = CRYPTO_IDS.map((id) => {
        const meta = CRYPTO_META[id]; const row = byPair.get(meta.pair); if (!row) return null;
        return {
          id, symbol: meta.symbol, name: meta.name, price: toFinite(row.lastPrice),
          change24h: round2(toFinite(row.priceChangePercent) ?? 0), change7d: null,
          marketCap: null, volume24h: toFinite(row.quoteVolume),
          high24h: toFinite(row.highPrice), low24h: toFinite(row.lowPrice),
          logoUrl: meta.logoUrl, sparkline: [], source: 'binance',
        };
      }).filter(Boolean);
    } catch (e2) { errors.push(`BN:${e2.message}`); }
  }

  // Batch stocks 4 at a time to avoid Yahoo rate-limits
  const stocks = [];
  for (let i = 0; i < TECH_STOCKS.length; i += 4) {
    const batch = TECH_STOCKS.slice(i, i + 4);
    const settled = await Promise.allSettled(batch.map((s) => fetchSingleStock(s)));
    for (const r of settled) {
      if (r.status === 'fulfilled') stocks.push(r.value);
    }
  }
  if (stocks.length === 0) errors.push('Stocks unavailable');
  return { crypto, stocks, fetchedAt: new Date().toISOString(), errors };
}

function classifyCategory(title, snippet) {
  const s = `${title} ${snippet}`.toLowerCase();
  if (/gpt|claude|gemini|llama|mistral|deepseek|qwen|llm|model|benchmark|agent|openai|anthropic|ai /.test(s)) return 'AI / MODELS';
  if (/nvidia|amd|tsmc|chip|gpu|silicon|apple|microsoft|google|meta|stock|market|funding|ipo/.test(s)) return 'INDUSTRY';
  if (/security|cve|breach|vuln|linux|rust|kernel|browser|open source|github/.test(s)) return 'SYSTEMS';
  return 'TECH';
}

function scoreSignal(item) {
  let s = 6;
  if (/launch|release|announc|new|breakthrough|open[- ]source|gpt|claude|gemini|deepseek|benchmark/i.test(item.title)) s += 2;
  return Math.min(10, Math.max(4, Math.round(s)));
}

async function fetchNews() {
  const settled = await Promise.allSettled(NEWS_FEEDS.map(async (f) => {
    const res = await nativeFetchText(f.url, { timeoutMs: 12000 });
    if (!res.ok) throw new Error(`${f.name} HTTP ${res.status}`);
    const isAtom = f.type === 'atom';
    const items = [];
    const re = isAtom ? /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi : /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
    for (const m of res.text.matchAll(re)) {
      const block = m[1];
      const title = stripHtml(extractTag(block, 'title'));
      const url = isAtom
        ? extractAtomLink(block)
        : stripHtml(extractTag(block, 'link')) || stripHtml(extractTag(block, 'guid'));
      if (!title || !/^https?:\/\//i.test(url)) continue;
      const pubRaw = extractTag(block, isAtom ? 'published' : 'pubDate') || extractTag(block, 'updated');
      const desc = extractTag(block, 'content:encoded') || extractTag(block, 'content') || extractTag(block, 'description') || extractTag(block, 'summary');
      const hnComments = f.type === 'hn_rss' ? stripHtml(extractTag(block, 'comments')) : null;
      items.push({
        id: hashStr(url), title, url, source: f.name, sourceKey: f.key,
        hnUrl: hnComments || null,
        publishedAt: pubRaw && !Number.isNaN(Date.parse(pubRaw)) ? new Date(pubRaw).toISOString() : new Date().toISOString(),
        snippet: stripHtml(desc).slice(0, 450),
        imageUrl: extractFeedImage(block, url) || extractFeedImage(desc, url),
        points: null, comments: null,
      });
      if (items.length >= 6) break;
    }
    return items;
  }));

  const articles = settled
    .filter((r) => r.status === 'fulfilled')
    .flatMap((r) => r.value)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 24)
    .map((a) => ({
      ...a,
      category: classifyCategory(a.title, a.snippet),
      signalScore: scoreSignal(a),
      summary: a.snippet.slice(0, 220) || a.title,
      whyItMatters: `Published on ${a.source}.`,
      bullets: a.snippet ? [a.snippet.slice(0, 140)] : [],
      summarizedBy: 'local-heuristic',
    }));

  const top = articles.slice(0, 3);
  const hourlyBrief = {
    headline: top[0]?.title || 'SignalDeck Live Dispatch',
    executiveSummary: top.map((t) => `${t.source}: ${t.title}`).join(' • ') || 'Pull to refresh or tap SYNC NOW.',
    watchNote: 'Add a Gemini API Key or Cloudflare AI Proxy URL in Control Deck (DECK) for AI answers.',
    generatedAt: new Date().toISOString(),
    sourceCount: NEWS_FEEDS.length,
    articleCount: articles.length,
  };
  return { news: articles, hourlyBrief };
}

async function fetchYouTubeFeeds(customChannels = []) {
  const channels = [...DEFAULT_YOUTUBE_CHANNELS, ...(customChannels || [])];
  const settled = await Promise.allSettled(channels.map(async (ch) => {
    const res = await nativeFetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(ch.id)}`, { timeoutMs: 10000 });
    if (!res.ok) throw new Error('rss fail');
    const out = [];
    for (const m of res.text.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)) {
      const b = m[1];
      const videoId = extractTag(b, 'yt:videoId');
      const title = extractTag(b, 'title');
      const pub = extractTag(b, 'published');
      if (!videoId || !title) continue;
      out.push({
        videoId, title, channelId: ch.id, channelName: ch.name, channel: ch.name, category: ch.category || 'AI / TECH',
        publishedAt: pub || new Date().toISOString(),
        publishedText: pub ? pub.slice(0, 10) : '',
        thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      });
      if (out.length >= 4) break;
    }
    return out;
  }));
  const videos = settled.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 40);
  const payload = { videos, fetchedAt: new Date().toISOString() };
  writeJson(STORAGE_FEEDS, payload);
  return payload;
}

async function searchYouTubeMusicMobile(query, filter = 'songs') {
  const q = String(query || '').trim();
  if (!q) return { ok: true, items: DEFAULT_YTM_STATIONS };
  try {
    const res = await nativeFetchJson('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com', Referer: 'https://music.youtube.com/' },
      body: {
        context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'US' } },
        query: q,
        ...(YTM_FILTER_PARAMS[filter] ? { params: decodeURIComponent(YTM_FILTER_PARAMS[filter]) } : {}),
      },
      timeoutMs: 10000,
    });
    const text = JSON.stringify(res);
    const ids = Array.from(new Set([...text.matchAll(/"videoId":"([A-Za-z0-9_-]{11})"/g)].map((m) => m[1]))).slice(0, 12);
    const items = [];
    for (const vid of ids) {
      const m = text.match(new RegExp(`"videoId":"${vid}"[\\s\\S]{0,600}?"text":"([^"]{2,120})"`));
      items.push({
        videoId: vid,
        title: m ? m[1] : `Track ${vid}`,
        artist: 'YouTube Music',
        duration: '',
        isLive: false,
        thumbnail: `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
        url: `https://music.youtube.com/watch?v=${vid}`,
      });
    }
    return { ok: true, items: items.length ? items : DEFAULT_YTM_STATIONS };
  } catch {
    return { ok: true, items: DEFAULT_YTM_STATIONS };
  }
}

async function searchYouTubeMobile(query) {
  const q = String(query || '').trim();
  if (!q) return { ok: true, items: [] };
  try {
    const res = await nativeFetchText(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { timeoutMs: 10000 });
    const items = [];
    const seen = new Set();
    for (const m of res.text.matchAll(/"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"[\s\S]{0,900}?"title":\{"runs":\[\{"text":"([^"]{2,140})"/g)) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      items.push({
        videoId: m[1],
        title: m[2],
        channelName: 'YouTube',
        channel: 'YouTube',
        publishedAt: new Date().toISOString(),
        publishedText: 'YouTube',
        thumbnail: `https://i.ytimg.com/vi/${m[1]}/mqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${m[1]}`,
      });
      if (items.length >= 12) break;
    }
    return { ok: true, items };
  } catch (e) {
    return { ok: false, items: [], error: e.message };
  }
}

async function resolveSpotifyMobile(raw) {
  const s = String(raw || '').trim();
  const uri = s.match(/^spotify:(track|album|playlist|episode|show|artist):([A-Za-z0-9]{10,32})$/i)
    || s.match(/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{10,32})/i);
  if (!uri) return { ok: false, error: 'Paste a valid Spotify track, album, or playlist link.' };
  const type = uri[1].toLowerCase();
  const id = uri[2];
  const url = `https://open.spotify.com/${type}/${id}`;
  let title = `${type.toUpperCase()} · ${id.slice(0, 6)}`;
  let thumbnail = null;
  try {
    const j = await nativeFetchJson(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { timeoutMs: 7000 });
    if (j.title) title = j.title;
    if (j.thumbnail_url) thumbnail = j.thumbnail_url;
  } catch {}
  return {
    ok: true,
    item: { type, id, url, embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`, title, subtitle: type, thumbnail, builtin: false },
  };
}

function parseYouTubeInput(raw) {
  const s = String(raw || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { kind: 'video', videoId: s, url: `https://www.youtube.com/watch?v=${s}` };
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  if (m) return { kind: 'video', videoId: m[1], url: `https://www.youtube.com/watch?v=${m[1]}` };
  return null;
}

async function callGeminiAsk({ prompt, contextText, history = [], attachments = [], webEnabled = true }) {
  const ai = getMobileAiSettings();
  const proxyUrl = (ai.aiProxyUrl || '').trim().replace(/\/+$/, '');
  const apiKey = (ai.geminiApiKey || '').trim();
  const endpointModel = 'gemini-4-helium';
  const uiModel = 'gemini-api:gemini-4-helium-medium';
  const mapsMode = /^\s*\/maps\s+/i.test(String(prompt || ''));
  const fullPrompt = `${contextText ? `Context:\n${contextText}\n\n` : ''}User question:\n${prompt}\n\nReply concisely in clean Markdown.`;
  const started = Date.now();

  if (proxyUrl) {
    const proxyToken = (ai.aiProxyToken || '').trim();
    if (isOpenAiGatewayUrl(proxyUrl)) {
      const gwModel = (ai.gatewayModel || 'gemini/gemini-helium').trim();
      const messages = [];
      for (const h of (history || []).slice(-8)) {
        if (!h?.text) continue;
        messages.push({ role: h.role === 'assistant' ? 'assistant' : 'user', content: String(h.text).slice(0, 2000) });
      }
      messages.push({ role: 'user', content: fullPrompt });
      const res = await nativeFetchText(`${proxyUrl}/chat/completions`, {
        method: 'POST',
        headers: buildProxyHeaders(proxyToken),
        body: { model: gwModel, messages, stream: false },
        timeoutMs: 90000,
      });
      if (!res.ok) throw new Error(`AI Gateway HTTP ${res.status}: ${String(res.text || '').slice(0, 200)}`);
      const json = res.parsed || JSON.parse(res.text);
      const answer = String(json?.choices?.[0]?.message?.content || '').trim();
      if (!answer) throw new Error('AI Gateway returned an empty response.');
      return { answer, sources: [], model: json?.model || gwModel, durationMs: Date.now() - started, engine: 'tailnet-gateway' };
    }
    const res = await nativeFetchText(`${proxyUrl}/api/gemini/structured`, {
      method: 'POST',
      headers: buildProxyHeaders(proxyToken),
      body: { prompt: fullPrompt, schema: { type: 'OBJECT', properties: { answer: { type: 'STRING' } }, required: ['answer'] }, model: endpointModel },
      timeoutMs: 75000,
    });
    if (!res.ok) throw new Error(`AI Proxy HTTP ${res.status}: ${res.text.slice(0, 200)}`);
    const json = res.parsed || JSON.parse(res.text);
    const answer = String(json?.data?.answer || json?.text || JSON.stringify(json));
    return { answer, sources: json?.sources || [], model: uiModel, durationMs: Date.now() - started, engine: 'proxy' };
  }

  if (apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(endpointModel)}:generateContent`;
    const contents = [];
    for (const h of (history || []).slice(-8)) {
      if (!h?.text) continue;
      contents.push({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(h.text).slice(0, 2000) }] });
    }
    const userParts = [{ text: fullPrompt }];
    for (const a of attachments || []) {
      const raw = String(a?.dataUrl || a?.url || '');
      const m = /^data:([^;,]+)?;base64,(.+)$/i.exec(raw);
      if (m && m[2]) {
        const mime = (m[1] || a?.mimeType || 'application/octet-stream').toLowerCase();
        if ((mime.startsWith('image/') || mime === 'application/pdf' || mime.startsWith('audio/')) && m[2].length <= 11 * 1024 * 1024) {
          userParts.push({ inlineData: { mimeType: mime, data: m[2] } });
        }
      }
    }
    contents.push({ role: 'user', parts: userParts });
    const reqBody = {
      contents,
      systemInstruction: {
        parts: [{
          text: mapsMode
            ? 'You have Google Maps grounding enabled. Provide accurate real-world places, addresses, hours, and directions concisely in Markdown.'
            : 'You are SignalDeck Copilot with live Google Search, URL Context (can read pasted links), and Python Code Execution enabled. Use Google Search for live AI releases, benchmarks, market prices, analyst consensus, or news; Python for calculations. Answer concisely in clean Markdown and cite sources.',
        }],
      },
      generationConfig: { thinkingConfig: { thinkingLevel: 'medium' } },
    };
    if (webEnabled !== false) {
      reqBody.tools = mapsMode
        ? [{ google_maps: {} }]
        : [{ google_search: {} }, { url_context: {} }, { code_execution: {} }];
    }
    const res = await nativeFetchText(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: reqBody,
      timeoutMs: 75000,
    });
    if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}: ${res.text.slice(0, 240)}`);
    const json = res.parsed || JSON.parse(res.text);
    const cand = json?.candidates?.[0];
    const answer = (cand?.content?.parts || [])
      .filter((p) => p?.thought !== true)
      .map((p) => {
        if (typeof p?.text === 'string' && p.text) return p.text;
        if (p?.executableCode?.code) return `\n\`\`\`python\n${String(p.executableCode.code).trim()}\n\`\`\`\n`;
        if (p?.codeExecutionResult?.output) return `\n\`\`\`text\n# Output\n${String(p.codeExecutionResult.output).trim()}\n\`\`\`\n`;
        return '';
      })
      .join('')
      .trim();
    const sources = [];
    const seen = new Set();
    for (const ch of cand?.groundingMetadata?.groundingChunks || []) {
      const src = ch?.web || ch?.maps;
      const uri = String(src?.uri || '').trim();
      if (!/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
      seen.add(uri);
      sources.push({ title: String(src?.title || uri).slice(0, 80), url: uri });
      if (sources.length >= 10) break;
    }
    if (!answer) throw new Error('Gemini returned empty response.');
    return { answer, sources, model: uiModel, durationMs: Date.now() - started, engine: webEnabled !== false ? 'Gemini API (Search+URL+Python)' : 'gemini' };
  }

  throw new Error('No AI credentials configured. Tap DECK → AI Connection and enter your Gemini API Key or Cloudflare AI Proxy URL.');
}

export function initSignalDeckMobile() {
  if (!Capacitor.isNativePlatform() || window.signalDeck) return;

  document.documentElement.dataset.platform = Capacitor.getPlatform();
  const listeners = new Map();
  const emit = (ev, payload) => {
    (listeners.get(ev) || []).forEach((fn) => { try { fn(payload); } catch {} });
  };
  const sub = (ev, cb) => {
    if (typeof cb !== 'function') return () => {};
    if (!listeners.has(ev)) listeners.set(ev, new Set());
    listeners.get(ev).add(cb);
    return () => listeners.get(ev)?.delete(cb);
  };

  let config = { ...DEFAULT_CONFIG, ...readJson(STORAGE_CONFIG, {}) };
  config.widgets = { ...DEFAULT_CONFIG.widgets, ...(config.widgets || {}) };
  config.media = { ...DEFAULT_CONFIG.media, ...(config.media || {}), collapsed: true };
  let bookmarks = readJson(STORAGE_BOOKMARKS, []);
  let dismissed = readJson(STORAGE_DISMISSED, []);
  let data = readJson(STORAGE_DATA, {
    benchmarks: { artificialAnalysis: null, lmarena: null, openrouter: null, epoch: null },
    markets: { crypto: [], stocks: [], fetchedAt: null },
    news: [],
    hourlyBrief: null,
    bookmarkedIds: bookmarks,
    dismissedIds: dismissed,
    stats: { sourceCount: 5 },
    lastUpdated: null,
  });
  let status = { phase: 'idle', isRefreshing: false, message: 'Ready', nextRefreshAt: null };
  let refreshing = false;

  const syncStatusBar = () => {
    const isCarbon = config.theme === 'carbon';
    const bgHex = isCarbon ? '#0d0d0c' : '#f1ece1';
    StatusBar.setBackgroundColor({ color: bgHex }).catch(() => {});
    StatusBar.setStyle({ style: isCarbon ? Style.Dark : Style.Light }).catch(() => {});
    try {
      window.DeckUpdateBridge?.setSystemBars?.(bgHex, isCarbon);
    } catch {}
  };
  syncStatusBar();

  CapApp.addListener('backButton', () => {
    const openSelect = document.querySelector('[data-sd-select-open="true"]');
    if (openSelect) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return;
    }
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      openDialog.close();
      return;
    }
    const openDrawer = document.querySelector('.sd-drawer-root[data-state="open"]');
    const drawerClose = openDrawer?.querySelector('button[aria-label*="Close"]');
    if (drawerClose) {
      drawerClose.click();
      return;
    }
    if (!config.media?.collapsed && window.innerWidth <= 900) {
      config = { ...config, media: { ...config.media, collapsed: true } };
      emit('config:updated', config);
      return;
    }
    if (config.workspaceView !== 'cockpit') {
      config = { ...config, workspaceView: 'cockpit' };
      writeJson(STORAGE_CONFIG, config);
      emit('config:updated', config);
      return;
    }
    CapApp.exitApp().catch(() => {});
  }).catch(() => {});

  const refreshAll = async () => {
    if (refreshing) return data;
    refreshing = true;
    const errs = [];
    const setSt = (phase, message) => {
      status = { phase, isRefreshing: true, message, nextRefreshAt: null };
      emit('refresh:progress', status);
    };
    try {
      setSt('syncing', 'Syncing AA, Arena, Markets & News...');
      const [aaRes, lmRes, orRes, mkRes, nwRes, ytRes] = await Promise.allSettled([
        fetchArtificialAnalysis(),
        fetchLMArena(),
        fetchOpenRouter(),
        fetchMarkets(),
        fetchNews(),
        fetchYouTubeFeeds(config.media?.customYoutubeChannels || []),
      ]);
      if (ytRes.status === 'fulfilled') emit('media:feedsUpdated', ytRes.value);
      if (aaRes.status === 'rejected') errs.push(`AA: ${aaRes.reason?.message}`);
      if (lmRes.status === 'rejected') errs.push(`Arena: ${lmRes.reason?.message}`);
      if (orRes.status === 'rejected') errs.push(`OR: ${orRes.reason?.message}`);
      if (mkRes.status === 'rejected') errs.push(`Mkts: ${mkRes.reason?.message}`);
      if (nwRes.status === 'rejected') errs.push(`News: ${nwRes.reason?.message}`);

      data = {
        ...data,
        benchmarks: {
          artificialAnalysis: aaRes.status === 'fulfilled' ? aaRes.value : data.benchmarks?.artificialAnalysis,
          lmarena: lmRes.status === 'fulfilled' ? lmRes.value : data.benchmarks?.lmarena,
          openrouter: orRes.status === 'fulfilled' ? orRes.value : data.benchmarks?.openrouter,
          epoch: data.benchmarks?.epoch || null,
        },
        markets: mkRes.status === 'fulfilled' ? mkRes.value : data.markets,
        news: nwRes.status === 'fulfilled' ? nwRes.value.news : data.news,
        hourlyBrief: nwRes.status === 'fulfilled' ? nwRes.value.hourlyBrief : data.hourlyBrief,
        bookmarkedIds: bookmarks,
        dismissedIds: dismissed,
        lastUpdated: new Date().toISOString(),
      };
      writeJson(STORAGE_DATA, data);
      emit('data:updated', data);
      status = {
        phase: errs.length ? 'warning' : 'idle',
        isRefreshing: false,
        message: errs.length ? errs.join(' | ').slice(0, 140) : 'Synced live',
        nextRefreshAt: new Date(Date.now() + (config.refreshIntervalMinutes || 60) * 60000).toISOString(),
      };
      emit('refresh:progress', status);
    } catch (e) {
      status = { phase: 'error', isRefreshing: false, message: String(e?.message || 'Sync failed'), nextRefreshAt: null };
      emit('refresh:progress', status);
    } finally {
      refreshing = false;
    }
    return data;
  };

  setTimeout(() => { refreshAll(); }, 250);

  window.signalDeck = {
    getData: async () => ({ ...data, bookmarkedIds: bookmarks, dismissedIds: dismissed }),
    refreshData: () => refreshAll(),
    refreshMarkets: async () => {
      try {
        const markets = await fetchMarkets();
        data = { ...data, markets };
        writeJson(STORAGE_DATA, data);
        emit('markets:updated', markets);
        return markets;
      } catch { return data.markets; }
    },
    getAiModels: async () => ({ defaultModel: 'gemini-api:gemini-4-helium-medium', models: AI_MODELS }),
    warmAI: async () => ({ ok: true }),
    askAI: async (payload) => {
      const prompt = String(payload?.prompt || payload?.question || '').trim();
      const topAA = (data.benchmarks?.artificialAnalysis?.top10Intelligence || []).slice(0, 5)
        .map((m, i) => `#${i + 1} ${m.shortName} (IQ ${m.intelligenceIndex}, $${m.blendedPrice ?? 'n/a'}/1M, ${m.outputSpeed ?? 'n/a'} tok/s)`).join('; ');
      const topCrypto = (data.markets?.crypto || []).map((c) => `${c.symbol} $${c.price} (${c.change24h}%)`).join(', ');
      const topNews = (data.news || []).slice(0, 5).map((n) => `- ${n.title} (${n.source})`).join('\n');
      const ctx = `Screen: SignalDeck Mobile\nTop AA Models: ${topAA}\nCrypto: ${topCrypto}\nTop News:\n${topNews}`;
      const res = await callGeminiAsk({ prompt, contextText: ctx, history: payload?.history, attachments: payload?.attachments, webEnabled: payload?.webEnabled });
      if (payload?.requestId) {
        emit('ai:stream', { requestId: payload.requestId, event: 'delta', text: res.answer });
      }
      return {
        answer: res.answer,
        images: [],
        sources: res.sources || [],
        model: res.model,
        durationMs: res.durationMs,
        firstTokenMs: res.durationMs,
        webEnabled: payload?.webEnabled !== false,
        engine: res.engine,
        answeredAt: new Date().toISOString(),
      };
    },
    onAiStream: (cb) => sub('ai:stream', cb),
    uploadAiAttachment: async (payload) => {
      const dataUrl = String(payload?.dataUrl || '').trim();
      const b64 = String(payload?.dataBase64 || '').trim();
      const mimeType = String(payload?.mimeType || 'application/octet-stream').toLowerCase();
      const resolvedUrl = dataUrl || (b64 ? `data:${mimeType};base64,${b64}` : '');
      if (!resolvedUrl) throw new Error('Empty attachment payload.');
      const filename = String(payload?.name || 'attachment').replace(/[^a-zA-Z0-9._-]/g, '_');
      return {
        id: `mob-${Date.now().toString(36)}`,
        name: payload?.name || filename,
        filename,
        mimeType,
        size: Number(payload?.size || Math.round((resolvedUrl.length * 3) / 4)),
        isImage: mimeType.startsWith('image/'),
        url: resolvedUrl,
        dataUrl: resolvedUrl,
      };
    },
    cancelAI: async () => ({ ok: true }),
    getSchedulerStatus: async () => status,
    getConfig: async () => config,
    updateConfig: async (patch) => {
      config = {
        ...config, ...patch,
        media: patch?.media ? { ...(config.media || {}), ...patch.media } : config.media,
        widgets: patch?.widgets ? { ...(config.widgets || {}), ...patch.widgets } : config.widgets,
      };
      writeJson(STORAGE_CONFIG, config);
      syncStatusBar();
      emit('config:updated', config);
      return config;
    },
    toggleWidget: async (scope, id, enabled) => {
      if (scope === 'app') {
        config = { ...config, widgets: { ...(config.widgets || {}), [id]: Boolean(enabled) } };
        writeJson(STORAGE_CONFIG, config);
        emit('config:updated', config);
      }
      return config;
    },
    windowControl: () => {},
    openExternal: (url) => {
      if (url && /^https?:\/\//i.test(url)) Browser.open({ url }).catch(() => window.open(url, '_blank'));
    },
    toggleBookmark: async (id) => {
      bookmarks = bookmarks.includes(id) ? bookmarks.filter((x) => x !== id) : [...bookmarks, id];
      writeJson(STORAGE_BOOKMARKS, bookmarks);
      emit('data:bookmarks', bookmarks);
      return bookmarks;
    },
    toggleDismiss: async (id, isDis = true) => {
      dismissed = isDis ? Array.from(new Set([...dismissed, id])) : dismissed.filter((x) => x !== id);
      writeJson(STORAGE_DISMISSED, dismissed);
      emit('data:dismissed', dismissed);
      return dismissed;
    },
    clearDismissed: async () => {
      dismissed = [];
      writeJson(STORAGE_DISMISSED, dismissed);
      emit('data:dismissed', dismissed);
      return dismissed;
    },
    getMediaState: async () => ({ activeSession: null, sessions: [], available: false }),
    getMediaPresets: async () => ({ spotifyPresets: DEFAULT_SPOTIFY_PRESETS, ytMusicStations: DEFAULT_YTM_STATIONS, youtubeChannels: DEFAULT_YOUTUBE_CHANNELS }),
    mediaControl: async () => ({ ok: false }),
    selectMediaSession: async () => ({ ok: false }),
    launchMediaApp: async (_p, url) => {
      if (url) Browser.open({ url }).catch(() => window.open(url, '_blank'));
    },
    searchYouTubeMusic: (query, filter) => searchYouTubeMusicMobile(query, filter),
    searchYouTube: (query) => searchYouTubeMobile(query),
    getYouTubeFeeds: async () => readJson(STORAGE_FEEDS, { videos: [], fetchedAt: null }),
    refreshYouTubeFeeds: async () => {
      const f = await fetchYouTubeFeeds(config.media?.customYoutubeChannels || []);
      emit('media:feedsUpdated', f);
      return f;
    },
    resolveSpotify: (input) => resolveSpotifyMobile(input),
    resolveYouTube: async (input) => {
      const parsed = parseYouTubeInput(input);
      return parsed ? { ok: true, item: parsed } : { ok: false, error: 'Invalid YouTube link.' };
    },
    resolveYouTubeChannel: async (input, category = 'AI / TECH') => {
      const s = String(input || '').trim();
      if (/^UC[A-Za-z0-9_-]{22}$/.test(s)) return { ok: true, channel: { id: s, name: s.slice(0, 12), category, builtin: false } };
      return { ok: false, error: 'Paste a UC... channel ID on mobile.' };
    },
    openMediaPopout: async (p) => {
      const target = p?.url
        || (p?.videoId ? `https://www.youtube.com/watch?v=${p.videoId}` : null)
        || (p?.listId ? `https://music.youtube.com/playlist?list=${p.listId}` : null);
      if (target) Browser.open({ url: target }).catch(() => window.open(target, '_blank'));
    },
    openMediaAuth: async () => ({ ok: false }),
    clearMediaSession: async () => ({ ok: true }),
    getCleanUserAgent: async () => navigator.userAgent,
    fetchYouTubePlaylist: async () => ({ ok: false, items: [] }),
    getGoogleAuthStatus: async () => ({ connected: false }),
    connectGoogleOAuth: async () => ({ ok: false }),
    syncGoogleLibrary: async () => ({ ok: false }),
    getGooglePlaylistItems: async () => ({ ok: false, items: [] }),
    disconnectGoogleOAuth: async () => ({ ok: true }),
    onDataUpdated: (cb) => sub('data:updated', cb),
    onMarketsUpdated: (cb) => sub('markets:updated', cb),
    onConfigUpdated: (cb) => sub('config:updated', cb),
    onRefreshProgress: (cb) => sub('refresh:progress', cb),
    onBookmarksUpdated: (cb) => sub('data:bookmarks', cb),
    onDismissedUpdated: (cb) => sub('data:dismissed', cb),
    onMediaUpdated: (cb) => sub('media:updated', cb),
    onMediaFeedsUpdated: (cb) => sub('media:feedsUpdated', cb),
    onMediaAuthComplete: (cb) => sub('media:authComplete', cb),
    onGoogleLoginHelp: (cb) => sub('media:googleLoginHelp', cb),
    onGoogleAuthUpdated: (cb) => sub('google:updated', cb),
  };
}
