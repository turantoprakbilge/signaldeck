/**
 * Org palette & precision instrument formatting helpers
 */

export const ORG_COLORS = {
  Google: '#4285F4',
  OpenAI: '#10A37F',
  Anthropic: '#D97757',
  xAI: '#E5E7EB',
  DeepSeek: '#38BDF8',
  Meta: '#818CF8',
  Alibaba: '#F97316',
  Mistral: '#F43F5E',
  Moonshot: '#A78BFA',
  Zhipu: '#2DD4BF',
  MiniMax: '#E879F9',
  Xiaomi: '#FB923C',
  Nvidia: '#84CC16',
  ByteDance: '#22D3EE',
  Amazon: '#FBBF24',
  Microsoft: '#60A5FA',
  Cohere: '#F472B6',
  Other: '#9CA3AF'
};

function hexLuminance(hex) {
  const m = String(hex || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function getOrgColor(org, fallback) {
  if (fallback && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(fallback)) {
    const lum = hexLuminance(fallback);
    // Avoid near-black brand hexes (e.g. OpenAI #000/#1f1f1f) vanishing on dark hardware decks.
    if (lum !== null && lum >= 0.14) return fallback;
  }
  return ORG_COLORS[org] || ORG_COLORS.Other;
}

export function formatRelativeTime(iso) {
  if (!iso) return '—';
  const diffSec = Math.floor((Date.now() - Date.parse(iso)) / 1000);
  if (diffSec < 60) return 'now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
}

export function formatCountdown(targetIso, nowMs = Date.now()) {
  if (!targetIso) return '--:--';
  const remaining = Math.max(0, Math.floor((Date.parse(targetIso) - nowMs) / 1000));
  const h = Math.floor(remaining / 3600);
  const m = Math.floor((remaining % 3600) / 60);
  const s = remaining % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatContext(tokens) {
  if (!tokens || tokens <= 0) return '—';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 === 0 ? 0 : 1)}M`;
  return `${Math.round(tokens / 1000)}K`;
}

export function formatPrice(per1M) {
  if (per1M === null || per1M === undefined || !Number.isFinite(per1M)) return '—';
  if (per1M === 0) return 'FREE';
  if (per1M < 0.1) return `$${per1M.toFixed(3)}`;
  if (per1M < 10) return `$${per1M.toFixed(2)}`;
  return `$${per1M.toFixed(1)}`;
}

export function formatQuote(price, currency = 'USD') {
  if (price === null || price === undefined || !Number.isFinite(price)) return '—';
  const sym = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  if (price >= 10000) return `${sym}${Math.round(price).toLocaleString('en-US')}`;
  if (price >= 1000) return `${sym}${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (price >= 10) return `${sym}${price.toFixed(2)}`;
  if (price >= 1) return `${sym}${price.toFixed(3)}`;
  return `${sym}${price.toFixed(4)}`;
}

export function formatPct(val) {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

export function formatLatency(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '—';
  if (sec < 1) return `${Math.round(sec * 1000)}ms`;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}m${s > 0 ? ` ${s}s` : ''}`;
}

export function formatSpeed(tokPerSec) {
  if (tokPerSec === null || tokPerSec === undefined || !Number.isFinite(tokPerSec)) return '—';
  if (tokPerSec >= 100) return `${Math.round(tokPerSec)}`;
  return tokPerSec.toFixed(1);
}

export function formatParams(n) {
  if (!n || !Number.isFinite(n)) return null;
  if (n >= 1e12) return `${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 100e9 ? 0 : 1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(0)}M`;
  return null;
}

export function openExternal(url) {
  if (!url) return;
  if (window.signalDeck?.openExternal) {
    window.signalDeck.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
