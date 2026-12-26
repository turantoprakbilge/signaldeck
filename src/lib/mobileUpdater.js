import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

const VERSIONS_URL = 'https://turantoprakbilge.github.io/DeckApps/versions.json';
const PUBLIC_OTA_MANIFEST_URL = 'https://github.com/turantoprakbilge/signaldeck/releases/download/ota-web-latest/ota-manifest.json';
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const MANAGED_STORES = new Set([
  'com.android.vending',
  'com.sec.android.app.samsungapps',
  'com.amazon.venezia',
  'com.huawei.appmarket',
  'org.fdroid.fdroid',
  'org.fdroid.basic',
  'com.looker.droidify',
]);

const AppUpdaterNative = registerPlugin('AppUpdater');

export function compareSemver(a, b) {
  const clean = (v) => String(v || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map((x) => Number(x) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function getInstallerPackage() {
  try {
    return String((window)?.DeckUpdateBridge?.getInstallerPackage?.() || '').trim();
  } catch {
    return '';
  }
}

function openDownloadUrl(url) {
  if (!url || !url.startsWith('https://')) return;
  try {
    if ((window)?.DeckUpdateBridge?.openExternalUrl?.(url)) return;
  } catch {}
  window.open(url, '_blank', 'noopener,noreferrer');
}

async function fetchJsonNative(url) {
  try {
    const res = await AppUpdaterNative.fetchJson({ url });
    return JSON.parse(res.body);
  } catch {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 7000);
    try {
      const resp = await fetch(`${url}?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store', signal: ctrl.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await resp.json();
    } finally {
      window.clearTimeout(timer);
    }
  }
}

function mountBanner(appSlug, opts) {
  const existing = document.getElementById('deck-update-banner');
  if (existing) existing.remove();

  const bar = document.createElement('div');
  bar.id = 'deck-update-banner';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  Object.assign(bar.style, {
    position: 'fixed',
    top: 'calc(env(safe-area-inset-top, 0px) + 8px)',
    left: '10px',
    right: '10px',
    zIndex: '2147483000',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    padding: '10px 12px',
    borderRadius: '2px',
    background: '#161614',
    color: '#F4F1EA',
    border: opts.kind === 'rollback' ? '1.5px solid #FB7185' : '1.5px solid #FF4D1C',
    boxShadow: '0 12px 32px rgba(0,0,0,0.52), 0 2px 0 rgba(0,0,0,0.85)',
    fontFamily: '"Space Grotesk", system-ui, -apple-system, sans-serif',
    fontSize: '13px',
    lineHeight: '1.35',
  });

  const left = document.createElement('div');
  Object.assign(left.style, { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '0', flex: '1' });
  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.textContent = opts.kind === 'web-ota'
    ? `Hızlı OTA hazır: v${opts.version}`
    : opts.kind === 'rollback'
      ? `Güvenli sürüme dönüldü (v${opts.version})`
      : `Yeni sürüm: v${opts.version} (APK)`;

  const sub = document.createElement('div');
  Object.assign(sub.style, {
    fontSize: '11.5px',
    color: '#A39E93',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  });
  sub.textContent = opts.notes || (opts.kind === 'web-ota'
    ? 'APK kurmadan anında uygulanır.'
    : 'Uygulama içinden güncellenir (verileriniz korunur).');
  left.append(title, sub);

  const actions = document.createElement('div');
  Object.assign(actions.style, { display: 'flex', alignItems: 'center', gap: '6px', flexShrink: '0' });

  if (opts.onApply) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = opts.kind === 'web-ota' ? 'Güncelle' : 'İndir & Kur';
    Object.assign(btn.style, {
      background: '#FF4D1C',
      color: '#FAF7F0',
      border: '1px solid #141311',
      borderRadius: '2px',
      padding: '8px 12px',
      minHeight: '36px',
      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
      fontWeight: '700',
      fontSize: '11px',
      textTransform: 'uppercase',
      letterSpacing: '0.06em',
      boxShadow: '0 2px 0 #8A2408',
      cursor: 'pointer',
    });
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = 'İndiriliyor…';
      const listener = await AppUpdaterNative.addListener('otaProgress', (ev) => {
        if (typeof ev?.percent === 'number') btn.textContent = `%${ev.percent}`;
      }).catch(() => null);
      try {
        await opts.onApply?.();
        bar.remove();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Tekrar Dene';
        sub.textContent = err?.message || 'Güncelleme başarısız.';
      } finally {
        if (listener) listener.remove().catch(() => {});
      }
    });
    actions.append(btn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Kapat');
  closeBtn.textContent = '×';
  Object.assign(closeBtn.style, {
    background: '#1F1E1B',
    color: '#D4CFC5',
    border: '1px solid #3A3731',
    borderRadius: '2px',
    width: '32px',
    height: '32px',
    fontSize: '16px',
    lineHeight: '1',
    cursor: 'pointer',
  });
  closeBtn.addEventListener('click', () => {
    try { localStorage.setItem(`deck_upd_dismissed_${appSlug}`, `${opts.kind}:${opts.version}`); } catch {}
    bar.remove();
  });

  actions.append(closeBtn);
  bar.append(left, actions);
  document.body.appendChild(bar);
}

export async function checkDeckAppUpdate(
  appSlug,
  options = {},
) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null;

  const installer = getInstallerPackage();
  if (installer && MANAGED_STORES.has(installer)) return null;

  const force = Boolean(options.force);
  const cacheKey = `deck_upd_cache_${appSlug}`;
  const dismissedKey = `deck_upd_dismissed_${appSlug}`;

  // Confirm healthy boot (disarms crash rollback for any active OTA bundle)
  AppUpdaterNative.notifyAppReady().catch(() => {});

  let localBuild = 0;
  let currentWebVersion = '0.0.0';
  let lastRollback = undefined;
  try {
    const info = await AppUpdaterNative.getAppInfo();
    localBuild = Number(info.versionCode) || 0;
    currentWebVersion = info.webVersion || info.versionName || '0.0.0';
    lastRollback = info.lastRollbackVersion;
  } catch {
    try {
      const capInfo = await CapApp.getInfo();
      localBuild = Number.parseInt(String(capInfo?.build || '0'), 10) || 0;
      currentWebVersion = capInfo?.version || '0.0.0';
    } catch { return null; }
  }

  if (lastRollback) {
    mountBanner(appSlug, { kind: 'rollback', version: lastRollback, versionCode: localBuild, notes: 'Önceki OTA paketi başlatılamadı; APK içindeki güvenli sürüme dönüldü.' });
  }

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
    try {
      manifest = await fetchJsonNative(VERSIONS_URL);
      try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: manifest })); } catch {}
    } catch {}
  }

  const remote = manifest?.apps?.[appSlug] || null;
  let webOta = remote?.webBundleUrl ? remote : null;

  if (PUBLIC_OTA_MANIFEST_URL) {
    try {
      const pubOta = await fetchJsonNative(PUBLIC_OTA_MANIFEST_URL);
      const pubVer = pubOta?.webVersion || pubOta?.appVersion || '0.0.0';
      const curVer = webOta?.webVersion || webOta?.version || '0.0.0';
      if (pubOta?.webBundleUrl && (!webOta || compareSemver(pubVer, curVer) > 0)) {
        webOta = pubOta;
      }
    } catch {}
  }

  const webVer = webOta?.webVersion || webOta?.appVersion || '';
  const hasValidWebOta = Boolean(
    webOta?.webBundleUrl &&
    /^[a-f0-9]{64}$/i.test(String(webOta?.webBundleSha256 || '')) &&
    compareSemver(webVer, currentWebVersion) > 0 &&
    Number(webOta?.minNativeVersionCode || 0) <= localBuild
  );

  if (hasValidWebOta && webOta?.webBundleUrl && webOta?.webBundleSha256) {
    const dismissed = localStorage.getItem(dismissedKey);
    if (force || dismissed !== `web-ota:${webVer}`) {
      mountBanner(appSlug, {
        kind: 'web-ota',
        version: webVer,
        versionCode: localBuild,
        notes: webOta.notes,
        onApply: async () => {
          await AppUpdaterNative.applyWebUpdate({
            url: webOta.webBundleUrl,
            sha256: webOta.webBundleSha256,
            version: webVer,
            minNativeVersionCode: Number(webOta.minNativeVersionCode || 0),
            reloadNow: true,
          });
        },
      });
    }
    return remote;
  }

  if (remote && remote.versionCode > localBuild) {
    const dismissed = localStorage.getItem(dismissedKey);
    if (force || dismissed !== `apk:${remote.version}`) {
      mountBanner(appSlug, {
        kind: 'apk',
        version: remote.version,
        versionCode: remote.versionCode,
        notes: remote.notes,
        onApply: async () => {
          const url = remote.apkUrl || remote.releaseUrl;
          if (!url) return;
          if (url.endsWith('.apk')) {
            const res = await AppUpdaterNative.downloadAndInstallApk({
              url,
              sha256: remote.apkSha256 || '',
              version: remote.version,
            });
            if (res?.status === 'NEEDS_PERMISSION') {
              throw new Error('Bilinmeyen kaynaklardan yükleme izni verip tekrar dokunun.');
            }
          } else {
            openDownloadUrl(url);
          }
        },
      });
    }
    return remote;
  }
  return null;
}

export function scheduleDeckUpdateCheck(appSlug) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try { (window).__deckCheckUpdate = () => checkDeckAppUpdate(appSlug, { force: true }); } catch {}
  // Disarm rollback promptly on boot even before remote check runs
  AppUpdaterNative.notifyAppReady().catch(() => {});
  window.setTimeout(() => { checkDeckAppUpdate(appSlug).catch(() => {}); }, 2200);
}
