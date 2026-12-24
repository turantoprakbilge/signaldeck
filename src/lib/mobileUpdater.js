import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

const VERSIONS_URL = 'https://turantoprakbilge.github.io/DeckApps/versions.json';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const MANAGED_STORES = new Set([
  'com.android.vending',
  'com.sec.android.app.samsungapps',
  'com.amazon.venezia',
  'com.huawei.appmarket',
  'org.fdroid.fdroid',
  'org.fdroid.basic',
  'com.looker.droidify',
]);

function getInstallerPackage() {
  try {
    return String(window?.DeckUpdateBridge?.getInstallerPackage?.() || '').trim();
  } catch {
    return '';
  }
}

function openDownloadUrl(url) {
  if (!url || !url.startsWith('https://')) return;
  try {
    if (window?.DeckUpdateBridge?.openExternalUrl?.(url)) return;
  } catch {}
  window.open(url, '_blank', 'noopener,noreferrer');
}

function mountUpdateBanner(appSlug, info) {
  if (document.getElementById('deck-update-banner')) return;

  const bar = document.createElement('div');
  bar.id = 'deck-update-banner';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  Object.assign(bar.style, {
    position: 'fixed',
    top: 'calc(env(safe-area-inset-top, 0px) + 8px)',
    left: '12px',
    right: '12px',
    zIndex: '2147483000',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    padding: '10px 12px',
    borderRadius: '10px',
    background: '#161513',
    color: '#F5F1E9',
    border: '1px solid rgba(255, 77, 28, 0.55)',
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.38)',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '13px',
    lineHeight: '1.35',
  });

  const left = document.createElement('div');
  Object.assign(left.style, { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '0', flex: '1' });

  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.textContent = `Yeni sürüm: v${info.version} çıktı`;

  const sub = document.createElement('div');
  Object.assign(sub.style, {
    fontSize: '11.5px',
    color: '#C5BEB1',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  });
  sub.textContent = info.notes || 'Güncellemek için dokunun (verileriniz korunur).';
  left.append(title, sub);

  const actions = document.createElement('div');
  Object.assign(actions.style, { display: 'flex', alignItems: 'center', gap: '6px', flexShrink: '0' });

  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.textContent = 'İndir';
  Object.assign(dlBtn.style, {
    background: '#FF4D1C',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '7px',
    padding: '7px 12px',
    fontWeight: '700',
    fontSize: '12.5px',
    cursor: 'pointer',
  });
  dlBtn.addEventListener('click', () => openDownloadUrl(info.apkUrl || info.releaseUrl));

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Kapat');
  closeBtn.textContent = '×';
  Object.assign(closeBtn.style, {
    background: 'transparent',
    color: '#B8B1A5',
    border: '1px solid rgba(245, 241, 233, 0.2)',
    borderRadius: '7px',
    width: '28px',
    height: '28px',
    fontSize: '16px',
    lineHeight: '1',
    cursor: 'pointer',
  });
  closeBtn.addEventListener('click', () => {
    try { localStorage.setItem(`deck_upd_dismissed_${appSlug}`, String(info.versionCode)); } catch {}
    bar.remove();
  });

  actions.append(dlBtn, closeBtn);
  bar.append(left, actions);
  document.body.appendChild(bar);
}

export async function checkDeckAppUpdate(appSlug, { force = false } = {}) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null;

  const installer = getInstallerPackage();
  if (installer && MANAGED_STORES.has(installer)) return null;

  const cacheKey = `deck_upd_cache_${appSlug}`;
  const dismissedKey = `deck_upd_dismissed_${appSlug}`;
  let manifest = null;

  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw && !force) {
      const parsed = JSON.parse(raw);
      if (parsed?.ts && Date.now() - parsed.ts < CHECK_INTERVAL_MS && parsed?.data) {
        manifest = parsed.data;
      }
    }
  } catch {}

  if (!manifest) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(`${VERSIONS_URL}?t=${Math.floor(Date.now() / 3600000)}`, {
        cache: 'no-store',
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      manifest = await res.json();
      try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: manifest })); } catch {}
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const remote = manifest?.apps?.[appSlug];
  if (!remote || !remote.versionCode) return null;

  let localBuild = 0;
  try {
    const appInfo = await CapApp.getInfo();
    localBuild = Number.parseInt(String(appInfo?.build || '0'), 10) || 0;
  } catch {
    return null;
  }

  if (remote.versionCode > localBuild) {
    const dismissed = localStorage.getItem(dismissedKey);
    if (force || dismissed !== String(remote.versionCode)) {
      mountUpdateBanner(appSlug, remote);
    }
    return remote;
  }
  return null;
}

export function scheduleDeckUpdateCheck(appSlug) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try { window.__deckCheckUpdate = () => checkDeckAppUpdate(appSlug, { force: true }); } catch {}
  setTimeout(() => { checkDeckAppUpdate(appSlug).catch(() => {}); }, 2500);
}
