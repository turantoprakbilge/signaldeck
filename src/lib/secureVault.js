/**
 * Hardware-backed Android Keystore secret helper (via DeckSecureVault bridge).
 * Never stores revocable AI proxy tokens or BYOK keys in plaintext localStorage on Android.
 */
export const DEFAULT_TAILNET_AI_URL = 'https://toprak.tail4c4803.ts.net:8443/v1';

export function isHardwareVault() {
  return typeof window !== 'undefined' && Boolean(window.DeckSecureVault?.getItem);
}

export function isOpenAiGatewayUrl(url) {
  return /\/v1(\/|$)/i.test(String(url || '').trim());
}

export function readVaultSecret(key, legacyPlainValue = '') {
  const legacy = String(legacyPlainValue || '').trim();
  if (isHardwareVault()) {
    try {
      const stored = String(window.DeckSecureVault.getItem(key) || '').trim();
      if (stored) return stored;
      if (legacy) {
        window.DeckSecureVault.setItem(key, legacy);
        return legacy;
      }
      return '';
    } catch {
      return '';
    }
  }
  return legacy;
}

export function writeVaultSecret(key, value) {
  const v = String(value || '').trim();
  if (isHardwareVault()) {
    try {
      if (v) window.DeckSecureVault.setItem(key, v);
      else window.DeckSecureVault.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function buildProxyHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  const t = String(token || '').trim();
  if (t) headers.Authorization = `Bearer ${t}`;
  return headers;
}
