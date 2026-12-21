/**
 * Local Antigravity CLI (`agy.exe`) Summarizer & Hourly Executive Brief Engine
 * Spawns agy.exe safely with `shell: false`, batches 5 articles per prompt,
 * strictly extracts JSON, and gracefully falls back per article on errors.
 */

const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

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

function resolveAgyPath() {
  if (cachedAgyPath && fs.existsSync(cachedAgyPath)) return cachedAgyPath;

  if (DEFAULT_AGY_PATH && fs.existsSync(DEFAULT_AGY_PATH)) {
    cachedAgyPath = DEFAULT_AGY_PATH;
    return cachedAgyPath;
  }

  try {
    const found = execFileSync('where.exe', ['agy'], {
      encoding: 'utf8',
      timeout: 4000,
      windowsHide: true
    })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && fs.existsSync(s));
    if (found.length > 0) {
      cachedAgyPath = found[0];
      return cachedAgyPath;
    }
  } catch {
    // ignore
  }

  return null;
}

function runAgyPrompt(prompt, timeoutSec = 120) {
  const agyPath = resolveAgyPath();
  if (!agyPath) {
    return Promise.reject(new Error('Local agy.exe not found'));
  }

  const args = [
    '-p',
    prompt,
    '--disable-slash-commands',
    '--output-format',
    'text',
    '--print-timeout',
    `${timeoutSec}s`
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(agyPath, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const killTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGTERM'); } catch {}
      reject(new Error(`agy timed out after ${timeoutSec + 15}s`));
    }, (timeoutSec + 15) * 1000);

    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });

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

async function summarizeArticles(articles, existingCacheNews = [], onProgress = () => {}) {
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
      reused.push({
        ...existingMap.get(a.id),
        points: a.points ?? existingMap.get(a.id).points,
        comments: a.comments ?? existingMap.get(a.id).comments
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
      const raw = await runAgyPrompt(prompt, 120);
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

async function generateHourlyBrief(articles, benchmarks, onProgress = () => {}) {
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
    const raw = await runAgyPrompt(prompt.slice(0, 9000), 90);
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

module.exports = {
  DEFAULT_AGY_PATH,
  resolveAgyPath,
  runAgyPrompt,
  extractJSON,
  summarizeArticles,
  generateHourlyBrief
};
