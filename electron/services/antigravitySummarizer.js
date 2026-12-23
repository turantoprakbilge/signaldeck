/**
 * Local Antigravity CLI (`agy.exe`) Summarizer & Hourly Executive Brief Engine
 * Spawns agy.exe safely with `shell: false`, batches 5 articles per prompt,
 * strictly extracts JSON, and gracefully falls back per article on errors.
 */

const { spawn, execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');

const execFileAsync = promisify(execFile);

const MAX_STDOUT_BYTES = 256 * 1024;
const MAX_STDERR_BYTES = 64 * 1024;
const NEGATIVE_CACHE_TTL_MS = 60 * 1000;
const POSITIVE_MODELS_TTL_MS = 5 * 60 * 1000;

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
      if (DEFAULT_AGY_PATH) {
        try {
          await fs.promises.access(DEFAULT_AGY_PATH, fs.constants.F_OK);
          cachedAgyPath = DEFAULT_AGY_PATH;
          cachedAgyCheckedAt = Date.now();
          return cachedAgyPath;
        } catch {}
      }

      try {
        const { stdout } = await execFileAsync('where.exe', ['agy'], {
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
  const defaultModel = readDefaultAgyModel();
  const agyPath = await resolveAgyPath();
  if (!agyPath) {
    return { available: false, defaultModel, models: [] };
  }

  const now = Date.now();
  if (cachedModels !== null) {
    const ttl = cachedModels.length > 0 ? POSITIVE_MODELS_TTL_MS : NEGATIVE_CACHE_TTL_MS;
    if (now - cachedModelsAt < ttl) {
      return { available: true, defaultModel, models: cachedModels };
    }
  }
  if (inflightListModels) return inflightListModels;

  inflightListModels = (async () => {
    const models = [];
    try {
      const { stdout } = await execFileAsync(agyPath, ['models'], {
        encoding: 'utf8',
        timeout: 15000,
        maxBuffer: 128 * 1024,
        windowsHide: true
      });
      for (const raw of String(stdout || '').split(/\r?\n/)) {
        const line = raw.trim();
        const tab = line.indexOf('\t');
        if (tab <= 0) continue;
        const id = line.slice(0, tab).trim();
        const label = line.slice(tab + 1).trim();
        if (isSafeModelId(id) && label) {
          models.push({ id, label });
        }
      }
    } catch {
      // ignore — negative-cached below
    } finally {
      inflightListModels = null;
    }
    cachedModels = models;
    cachedModelsAt = Date.now();
    return { available: true, defaultModel, models };
  })();

  return inflightListModels;
}

async function runAgyPrompt(prompt, timeoutSec = 120, model = '') {
  const agyPath = await resolveAgyPath();
  if (!agyPath) {
    throw new Error('Local agy.exe not found');
  }

  const args = ['-p', prompt];
  const cleanModel = String(model || '').trim();
  if (cleanModel && cleanModel !== 'default' && isSafeModelId(cleanModel)) {
    args.push('--model', cleanModel);
  }
  args.push(
    '--disable-slash-commands',
    '--output-format',
    'text',
    '--print-timeout',
    `${timeoutSec}s`
  );

  return new Promise((resolve, reject) => {
    const child = spawn(agyPath, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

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
      stdout += stdoutBytes > MAX_STDOUT_BYTES ? str.slice(0, Math.max(0, MAX_STDOUT_BYTES - (stdoutBytes - chunk.length))) : str;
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
      if (code !== 0 && !stdout.trim()) {
        return reject(new Error(`agy exited with code ${code}: ${stderr.trim().slice(0, 300)}`));
      }
      resolve(stdout.trim());
    });
  });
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
      const raw = await runAgyPrompt(prompt, 120, model);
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
    'LMArena Top 3 (Human Elo):',
    JSON.stringify(topArena)
  ].filter(Boolean).join('\n');

  try {
    const raw = await runAgyPrompt(prompt.slice(0, 9000), 90, model);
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
    `LMArena Top 8 Elo:\n${lmTop.join('\n') || 'n/a'}`,
    `Release Ledger — Epoch AI Recent Drops:\n${epochDrops.join('\n') || 'n/a'}`,
    `Release Ledger — OpenRouter Newest Models:\n${orDrops.join('\n') || 'n/a'}`,
    `Crypto Markets:\n${crypto.join('\n') || 'n/a'}`,
    `Stock Markets:\n${stocks.join('\n') || 'n/a'}`,
    `Hourly Brief:\n${brief}`,
    `News Dispatches (${(cache?.news || []).length}):\n${newsLines.join('\n') || 'n/a'}`
  ].filter(Boolean).join('\n\n');
}

async function askScreenAssistant({ question, history = [], screenContext = {}, cache = {}, model = '' }) {
  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion) {
    throw new Error('Question cannot be empty');
  }

  const startedAt = Date.now();
  const snapshot = buildScreenSnapshot(cache, screenContext);
  const recentHistory = (history || [])
    .slice(-6)
    .map((msg) => `${msg.role === 'assistant' ? 'ASSISTANT' : 'USER'}: ${String(msg.text || '').slice(0, 600)}`)
    .join('\n');

  const prompt = [
    'You are SignalDeck Copilot, running 100% locally via Antigravity CLI (agy.exe) on the user\'s desktop.',
    'Answer the user\'s question clearly, concisely, and accurately using ONLY the live SignalDeck screen snapshot below.',
    'If a detail is not in the snapshot, say so honestly. Format with crisp Markdown bullets and bold numbers/names.',
    'Do NOT output JSON — respond naturally as a sharp analyst.',
    '',
    '=== LIVE SIGNALDECK SCREEN DATA ===',
    snapshot.slice(0, 12000),
    recentHistory ? `\n=== RECENT CHAT ===\n${recentHistory}` : '',
    '',
    `=== USER QUESTION ===\n${cleanQuestion.slice(0, 1000)}`
  ].filter(Boolean).join('\n');

  const raw = await runAgyPrompt(prompt.slice(0, 15500), 120, model);
  const answer = String(raw || '').trim();
  if (!answer) {
    throw new Error('Local Antigravity returned an empty response');
  }
  return {
    answer,
    model: model && model !== 'default' ? model : readDefaultAgyModel(),
    answeredAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    engine: 'Local Antigravity (agy)'
  };
}

module.exports = {
  DEFAULT_AGY_PATH,
  resolveAgyPath,
  readDefaultAgyModel,
  listAgyModels,
  runAgyPrompt,
  extractJSON,
  summarizeArticles,
  generateHourlyBrief,
  askScreenAssistant
};
