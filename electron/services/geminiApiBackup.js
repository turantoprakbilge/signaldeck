const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const AGY_MODEL_ID = 'gemini-helium-low';
const AGY_MEDIUM_MODEL_ID = 'gemini-helium-medium';
const API_MODEL_ID = 'gemini-api:gemini-4-helium-medium';
const API_ENDPOINT_MODEL = 'gemini-4-helium';
const API_THINKING_LEVEL = 'medium';

const ALLOWED_MODELS = [
  { id: AGY_MODEL_ID, label: 'Gemini Helium (Low)' },
  { id: AGY_MEDIUM_MODEL_ID, label: 'Gemini Helium (Medium)' },
  { id: API_MODEL_ID, label: 'Gemini Helium (Medium) · API Backup' }
];

const ALLOWED_MODEL_IDS = new Set(ALLOWED_MODELS.map((m) => m.id));

const TEXT_EXTS = new Set([
  '.txt', '.md', '.csv', '.json', '.log', '.xml', '.yaml', '.yml',
  '.js', '.ts', '.jsx', '.tsx', '.mjs', '.py', '.cs', '.sql', '.html', '.css', '.ps1'
]);

let cachedRegKey = null;
let cachedRegChecked = false;

function normalizeModel(id) {
  const norm = String(id || '').trim().toLowerCase();
  return ALLOWED_MODEL_IDS.has(norm) ? norm : AGY_MODEL_ID;
}

function isApiModel(id) {
  return String(id || '').trim().toLowerCase() === API_MODEL_ID;
}

function resolveGeminiApiKey() {
  const envVal = String(process.env.GEMINI_API_KEY || '').trim();
  if (envVal) return envVal;
  if (process.platform === 'win32' && !cachedRegChecked) {
    cachedRegChecked = true;
    try {
      const out = execFileSync('reg.exe', ['query', 'HKCU\\Environment', '/v', 'GEMINI_API_KEY'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 2500
      });
      const m = /GEMINI_API_KEY\s+REG_(?:EXPAND_)?SZ\s+(.+)/i.exec(out);
      if (m && m[1]) cachedRegKey = m[1].trim();
    } catch {
      cachedRegKey = '';
    }
  }
  if (cachedRegKey) return cachedRegKey;
  try {
    const vaultPath = process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'DeckApps', 'ai-vault.json')
      : path.join(os.homedir(), '.deckapps', 'ai-vault.json');
    if (fs.existsSync(vaultPath)) {
      const parsed = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
      const vk = String(parsed?.geminiApiKey || '').trim();
      if (vk) return vk;
    }
  } catch {}
  return '';
}

function hasGeminiApiKey() {
  return Boolean(resolveGeminiApiKey());
}

function isUserCancelError(err) {
  const msg = String(err?.message || err || '');
  return err?.name === 'AbortError' || /Request cancelled|aborted/i.test(msg);
}

function buildUserParts(prompt, attachments = []) {
  const parts = [{ text: String(prompt || '').trim() || 'Analyze the attached file(s).' }];
  for (const a of attachments || []) {
    const filePath = a?.path;
    if (!filePath || !fs.existsSync(filePath)) continue;
    try {
      const stat = fs.statSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mime = String(a?.mimeType || '').split(';')[0].trim().toLowerCase();
      if ((mime.startsWith('image/') || mime === 'application/pdf' || mime.startsWith('audio/')) && stat.size <= 8 * 1024 * 1024) {
        parts.push({
          inlineData: {
            mimeType: mime,
            data: fs.readFileSync(filePath).toString('base64')
          }
        });
      } else if (TEXT_EXTS.has(ext) && stat.size <= 128 * 1024) {
        parts.push({
          text: `\n--- Attached file: ${a.name || path.basename(filePath)} ---\n${fs.readFileSync(filePath, 'utf8')}`
        });
      }
    } catch {}
  }
  return parts;
}

async function runGeminiApi({
  prompt,
  attachments = [],
  history = [],
  webEnabled = true,
  timeoutMs = 120000,
  onDelta = null,
  onStatus = null,
  signal = null,
  isFallback = false
}) {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) throw new Error('GEMINI_API_KEY environment variable is not set');

  const startedAt = Date.now();
  let firstTokenMs = null;
  const ac = new AbortController();
  const onParentAbort = () => ac.abort();
  if (signal) {
    if (signal.aborted) throw new Error('Request cancelled.');
    signal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = setTimeout(() => ac.abort(), timeoutMs);

  const mapsMode = /^\s*\/maps\s+/i.test(String(prompt || ''));
  const tools = webEnabled === false
    ? undefined
    : mapsMode
      ? [{ google_maps: {} }]
      : [{ google_search: {} }, { url_context: {} }, { code_execution: {} }];
  const sysText = mapsMode
    ? 'You have Google Maps grounding enabled. Provide accurate real-world places, addresses, hours, and directions concisely in Markdown.'
    : 'You are SignalDeck Copilot with live Google Search, URL Context (can read pasted URLs), and Python Code Execution enabled. Use Google Search for live AI releases, benchmarks, market prices, analyst consensus, or news; URL Context for links; Python Code Execution for calculations. Answer concisely in clean Markdown and cite sources.';

  const contents = [];
  for (const h of (history || []).slice(-10)) {
    if (!h?.text) continue;
    contents.push({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(h.text).slice(0, 2500) }] });
  }
  contents.push({ role: 'user', parts: buildUserParts(prompt, attachments) });

  const reqPayload = {
    contents,
    systemInstruction: { parts: [{ text: sysText }] },
    generationConfig: { thinkingConfig: { thinkingLevel: API_THINKING_LEVEL } }
  };
  if (tools) reqPayload.tools = tools;
  const body = JSON.stringify(reqPayload);

  const useStream = typeof onDelta === 'function';
  const endpoint = useStream
    ? `https://generativelanguage.googleapis.com/v1beta/models/${API_ENDPOINT_MODEL}:streamGenerateContent?alt=sse`
    : `https://generativelanguage.googleapis.com/v1beta/models/${API_ENDPOINT_MODEL}:generateContent`;

  try {
    onStatus?.(isFallback ? 'Falling back to Gemini API (Helium Medium + Tools)...' : 'Calling Gemini API (Helium Medium + Tools)...');

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body,
      signal: ac.signal
    });

    if (!res.ok) {
      let msg = `Gemini API HTTP ${res.status}`;
      try {
        const rawErr = await res.text();
        const parsed = JSON.parse(rawErr);
        msg = parsed?.error?.message ? `Gemini API: ${parsed.error.message}` : rawErr.slice(0, 320);
      } catch {}
      throw new Error(msg);
    }

    let fullText = '';
    let lastQuery = '';
    const sources = [];
    const seenUrls = new Set();

    const consume = (obj) => {
      const cand = obj?.candidates?.[0];
      const gm = cand?.groundingMetadata;
      if (gm) {
        const q0 = gm.webSearchQueries?.[0];
        if (q0 && q0 !== lastQuery && onStatus) {
          lastQuery = q0;
          onStatus(`Searching Google: ${String(q0).slice(0, 42)}`);
        }
        for (const ch of gm.groundingChunks || []) {
          if (sources.length >= 12) break;
          const src = ch?.web || ch?.maps;
          const uri = String(src?.uri || '').trim();
          if (!/^https?:\/\//i.test(uri) || seenUrls.has(uri)) continue;
          seenUrls.add(uri);
          sources.push({ title: String(src?.title || uri).slice(0, 80), url: uri });
        }
      }
      const parts = cand?.content?.parts || [];
      for (const p of parts) {
        if (p?.thought === true) continue;
        let delta = typeof p?.text === 'string' ? p.text : '';
        if (!delta) {
          if (p?.executableCode?.code) delta = `\n\`\`\`python\n${String(p.executableCode.code).trim()}\n\`\`\`\n`;
          else if (p?.codeExecutionResult?.output) delta = `\n\`\`\`text\n# Output\n${String(p.codeExecutionResult.output).trim()}\n\`\`\`\n`;
        }
        if (!delta) continue;
        if (firstTokenMs === null) firstTokenMs = Date.now() - startedAt;
        fullText += delta;
        if (useStream) onDelta(delta, fullText, firstTokenMs);
      }
    };

    if (!useStream) {
      consume(await res.json());
    } else {
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try { consume(JSON.parse(jsonStr)); } catch {}
        }
      }
      const tail = buf.trim();
      if (tail.startsWith('data:')) {
        const jsonStr = tail.slice(5).trim();
        if (jsonStr && jsonStr !== '[DONE]') {
          try { consume(JSON.parse(jsonStr)); } catch {}
        }
      }
    }

    const cleanText = fullText.trim();
    if (!cleanText) throw new Error('Gemini API returned empty response');
    return {
      text: cleanText,
      sources,
      model: API_MODEL_ID,
      durationMs: Date.now() - startedAt,
      firstTokenMs,
      fallback: isFallback
    };
  } catch (err) {
    if (signal?.aborted) throw new Error('Request cancelled.');
    if (err?.name === 'AbortError') throw new Error(`Gemini API timed out after ${Math.round(timeoutMs / 1000)}s`);
    throw err;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onParentAbort);
  }
}

module.exports = {
  AGY_MODEL_ID,
  AGY_MEDIUM_MODEL_ID,
  API_MODEL_ID,
  API_ENDPOINT_MODEL,
  ALLOWED_MODELS,
  normalizeModel,
  isApiModel,
  resolveGeminiApiKey,
  hasGeminiApiKey,
  isUserCancelError,
  runGeminiApi
};
