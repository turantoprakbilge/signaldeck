/**
 * Org color palette & formatting helpers shared across SignalDeck widgets
 */

export const ORG_STYLES = {
  Google: { bg: 'bg-sky-500/15', text: 'text-sky-300', border: 'border-sky-400/25', dot: '#38BDF8', bar: '#38BDF8' },
  OpenAI: { bg: 'bg-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-400/25', dot: '#10B981', bar: '#10B981' },
  Anthropic: { bg: 'bg-amber-500/15', text: 'text-amber-300', border: 'border-amber-400/25', dot: '#F59E0B', bar: '#F59E0B' },
  xAI: { bg: 'bg-slate-400/15', text: 'text-slate-200', border: 'border-slate-300/25', dot: '#E2E8F0', bar: '#CBD5E1' },
  DeepSeek: { bg: 'bg-cyan-500/15', text: 'text-cyan-300', border: 'border-cyan-400/25', dot: '#22D3EE', bar: '#22D3EE' },
  Meta: { bg: 'bg-indigo-500/15', text: 'text-indigo-300', border: 'border-indigo-400/25', dot: '#818CF8', bar: '#818CF8' },
  Alibaba: { bg: 'bg-orange-500/15', text: 'text-orange-300', border: 'border-orange-400/25', dot: '#FB923C', bar: '#FB923C' },
  Mistral: { bg: 'bg-rose-500/15', text: 'text-rose-300', border: 'border-rose-400/25', dot: '#FB7185', bar: '#FB7185' },
  Moonshot: { bg: 'bg-violet-500/15', text: 'text-violet-300', border: 'border-violet-400/25', dot: '#A78BFA', bar: '#A78BFA' },
  Zhipu: { bg: 'bg-teal-500/15', text: 'text-teal-300', border: 'border-teal-400/25', dot: '#2DD4BF', bar: '#2DD4BF' },
  MiniMax: { bg: 'bg-fuchsia-500/15', text: 'text-fuchsia-300', border: 'border-fuchsia-400/25', dot: '#E879F9', bar: '#E879F9' },
  Xiaomi: { bg: 'bg-orange-500/15', text: 'text-orange-300', border: 'border-orange-400/25', dot: '#FDBA74', bar: '#FDBA74' },
  Nvidia: { bg: 'bg-lime-500/15', text: 'text-lime-300', border: 'border-lime-400/25', dot: '#A3E635', bar: '#A3E635' },
  ByteDance: { bg: 'bg-cyan-500/15', text: 'text-cyan-200', border: 'border-cyan-400/25', dot: '#67E8F9', bar: '#67E8F9' },
  Other: { bg: 'bg-slate-600/20', text: 'text-slate-300', border: 'border-slate-500/25', dot: '#94A3B8', bar: '#94A3B8' }
};

export function getOrgStyle(org) {
  return ORG_STYLES[org] || ORG_STYLES.Other;
}

export const CATEGORY_STYLES = {
  'AI Models': 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  DevTools: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
  Hardware: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  'Open Source': 'bg-violet-500/15 text-violet-300 border-violet-400/30',
  Industry: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  Research: 'bg-sky-500/15 text-sky-300 border-sky-400/30'
};

export function formatRelativeTime(iso) {
  if (!iso) return '—';
  const diffSec = Math.floor((Date.now() - Date.parse(iso)) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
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
  if (per1M === 0) return 'Free';
  if (per1M < 0.1) return `$${per1M.toFixed(3)}`;
  if (per1M < 10) return `$${per1M.toFixed(2)}`;
  return `$${per1M.toFixed(1)}`;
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
