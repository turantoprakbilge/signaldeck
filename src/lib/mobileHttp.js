import { Capacitor, CapacitorHttp } from '@capacitor/core';

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function isNativeMobile() {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function nativeFetchText(url, opts = {}) {
  const { method = 'GET', headers = {}, body, timeoutMs = 18000 } = opts;
  const reqHeaders = {
    'User-Agent': DESKTOP_UA,
    'x-cap-user-agent': DESKTOP_UA,
    'Accept-Language': 'en-US,en;q=0.9',
    ...headers,
  };

  if (isNativeMobile()) {
    let payload = body;
    if (typeof payload === 'string' && /json/i.test(reqHeaders['Content-Type'] || reqHeaders['content-type'] || '')) {
      try { payload = JSON.parse(payload); } catch {}
    }
    const res = await CapacitorHttp.request({
      url,
      method,
      headers: reqHeaders,
      ...(payload !== undefined ? { data: payload } : {}),
      responseType: 'text',
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    const status = Number(res.status) || 0;
    const raw =
      typeof res.data === 'string'
        ? res.data
        : res.data === null || res.data === undefined
        ? ''
        : JSON.stringify(res.data);
    return {
      ok: status >= 200 && status < 300,
      status,
      text: raw,
      parsed: res.data !== null && typeof res.data === 'object' ? res.data : null,
      headers: res.headers || {},
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        ...headers,
      },
      body: body !== undefined && typeof body !== 'string' ? JSON.stringify(body) : body,
      signal: controller.signal,
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text, parsed: null, headers: Object.fromEntries(res.headers.entries()) };
  } finally {
    clearTimeout(timer);
  }
}

export async function nativeFetchJson(url, opts = {}) {
  const res = await nativeFetchText(url, {
    ...opts,
    headers: { Accept: 'application/json', ...(opts.headers || {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  if (res.parsed !== null) return res.parsed;
  return JSON.parse(res.text);
}
