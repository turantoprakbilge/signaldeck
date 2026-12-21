/**
 * Live benchmark fetchers & parsers for:
 *  - LMArena text leaderboard CSV
 *  - SWE-bench official leaderboards JSON
 *  - OpenRouter models API (live pricing & context windows)
 *  - Epoch AI notable models CSV (RFC-4180 multiline-safe parser)
 *  - Pareto Frontier Elo-vs-Cost joiner
 */

const ENDPOINTS = {
  lmarena: 'https://raw.githubusercontent.com/arielshakaramiro/llm-leaderboard-tracker/main/data/text.csv',
  swebench: 'https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json',
  openrouter: 'https://openrouter.ai/api/v1/models',
  epoch: 'https://epoch.ai/data/notable_ai_models.csv'
};

const FETCH_TIMEOUT_MS = 20000;

async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'SignalDeck/1.0 (Desktop Mission Control)',
        'Accept': 'application/json, text/csv, text/plain, */*'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * RFC-4180 compliant CSV parser that properly handles quoted fields
 * containing commas, escaped quotes (""), and embedded newlines.
 */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (i + 1 < len && text[i + 1] === '\n') i++;
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().replace(/^\uFEFF/, ''));
  const result = [];
  for (let r = 1; r < rows.length; r++) {
    const vals = rows[r];
    if (vals.length === 1 && vals[0] === '') continue;
    const obj = {};
    for (let c = 0; c < header.length; c++) {
      obj[header[c]] = vals[c] !== undefined ? vals[c] : '';
    }
    result.push(obj);
  }
  return result;
}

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
  if (s.includes('xiaomi')) return 'Xiaomi';
  if (s.includes('baidu')) return 'Baidu';
  if (s.includes('bytedance') || s.includes('doubao')) return 'ByteDance';
  if (s.includes('nvidia')) return 'Nvidia';
  if (s.includes('microsoft')) return 'Microsoft';
  if (s.includes('amazon')) return 'Amazon';
  if (s.includes('cohere')) return 'Cohere';
  return rawOrg.split(',')[0].trim();
}

function toFiniteNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

async function fetchLMArena() {
  const res = await fetchWithTimeout(ENDPOINTS.lmarena, 25000);
  const text = await res.text();
  const rows = parseCSV(text);

  // Group by snapshot date
  const byDate = new Map();
  for (const r of rows) {
    const date = (r.date || '').trim();
    const model = (r.model || '').trim();
    const rating = toFiniteNumber(r.rating);
    if (!date || !model || rating === null) continue;
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push({
      date,
      model,
      organization: (r.organization || '').trim(),
      orgLabel: normalizeOrg(r.organization),
      license: (r.license || 'Unknown').trim(),
      rating: Math.round(rating * 10) / 10,
      ratingLower: toFiniteNumber(r.rating_lower),
      ratingUpper: toFiniteNumber(r.rating_upper),
      votes: toFiniteNumber(r.votes) || 0,
      rank: toFiniteNumber(r.rank) || 0
    });
  }

  const dates = Array.from(byDate.keys()).sort();
  if (dates.length === 0) {
    throw new Error('LMArena CSV parsed zero valid snapshots');
  }

  const latestDate = dates[dates.length - 1];
  const prevDate = dates.length >= 2 ? dates[dates.length - 2] : null;
  const prevMap = new Map();
  if (prevDate) {
    for (const m of byDate.get(prevDate)) {
      prevMap.set(m.model, m);
    }
  }

  const latest = byDate
    .get(latestDate)
    .sort((a, b) => (b.rating - a.rating) || (a.rank - b.rank))
    .map((m, idx) => {
      const rank = m.rank > 0 ? m.rank : idx + 1;
      const prev = prevMap.get(m.model);
      const deltaRating = prev ? Math.round((m.rating - prev.rating) * 10) / 10 : null;
      const deltaRank = prev && prev.rank > 0 ? prev.rank - rank : null;
      return {
        ...m,
        rank,
        ci: m.ratingLower !== null && m.ratingUpper !== null
          ? Math.round(((m.ratingUpper - m.ratingLower) / 2) * 10) / 10
          : null,
        deltaRating,
        deltaRank,
        isNew: !prev && prevDate !== null
      };
    });

  return {
    snapshotDate: latestDate,
    previousDate: prevDate,
    totalModels: latest.length,
    models: latest
  };
}

function extractOrgFromTags(tags) {
  if (!Array.isArray(tags)) return null;
  for (const tag of tags) {
    if (typeof tag === 'string' && tag.startsWith('Org:')) {
      return tag.slice(4).trim();
    }
  }
  return null;
}

async function fetchSWEBench() {
  const res = await fetchWithTimeout(ENDPOINTS.swebench, 25000);
  const json = await res.json();
  if (!Array.isArray(json.leaderboards)) {
    throw new Error('SWE-bench leaderboards.json missing leaderboards array');
  }

  const leaderboards = {};
  for (const board of json.leaderboards) {
    const key = String(board.name || '').trim();
    if (!key || !Array.isArray(board.results)) continue;

    const entries = board.results
      .map((item) => {
        const resolved = toFiniteNumber(item.resolved);
        if (resolved === null) return null;
        const rawOrg =
          item.model_org ||
          item.agent_org ||
          extractOrgFromTags(item.tags) ||
          '';
        return {
          name: item.name || item.model_display || 'Unknown',
          modelDisplay: item.model_display || null,
          agent: item.agent || null,
          org: normalizeOrg(rawOrg),
          rawOrg: rawOrg || 'Unknown',
          resolved: Math.round(resolved * 100) / 100,
          date: item.date || null,
          modelReleaseDate: item.model_release_date || null,
          cost: toFiniteNumber(item.cost),
          instanceCost: toFiniteNumber(item.instance_cost),
          reasoningEffort: item.reasoning_effort || null,
          osModel: Boolean(item.os_model),
          osSystem: Boolean(item.os_system),
          checked: Boolean(item.checked),
          site: item.site || null,
          tags: Array.isArray(item.tags) ? item.tags : []
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.resolved - a.resolved)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

    leaderboards[key] = entries;
  }

  return {
    availableBoards: Object.keys(leaderboards),
    leaderboards
  };
}

async function fetchOpenRouter() {
  const res = await fetchWithTimeout(ENDPOINTS.openrouter, 20000);
  const json = await res.json();
  if (!Array.isArray(json.data)) {
    throw new Error('OpenRouter API missing data array');
  }

  const models = json.data
    .map((m) => {
      const promptPerTok = toFiniteNumber(m.pricing?.prompt);
      const completionPerTok = toFiniteNumber(m.pricing?.completion);
      const inputPer1M = promptPerTok !== null && promptPerTok >= 0 ? promptPerTok * 1_000_000 : null;
      const outputPer1M = completionPerTok !== null && completionPerTok >= 0 ? completionPerTok * 1_000_000 : null;
      // Blended 3:1 input:output ratio (standard industry benchmark assumption)
      const blendedPer1M =
        inputPer1M !== null && outputPer1M !== null
          ? Math.round(((inputPer1M * 3 + outputPer1M) / 4) * 10000) / 10000
          : null;
      const createdMs = toFiniteNumber(m.created) ? Number(m.created) * 1000 : null;
      const providerSlug = (m.id || '').split('/')[0] || '';
      return {
        id: m.id,
        slug: m.canonical_slug || m.id,
        name: m.name || m.id,
        provider: normalizeOrg(providerSlug),
        providerSlug,
        contextLength: toFiniteNumber(m.context_length) || 0,
        inputPer1M: inputPer1M !== null ? Math.round(inputPer1M * 10000) / 10000 : null,
        outputPer1M: outputPer1M !== null ? Math.round(outputPer1M * 10000) / 10000 : null,
        blendedPer1M,
        isOpenWeight: Boolean(m.is_open_weight),
        isFree: blendedPer1M === 0,
        createdAt: createdMs ? new Date(createdMs).toISOString() : null,
        createdTs: createdMs || 0,
        description: (m.description || '').slice(0, 260)
      };
    })
    .filter((m) => m.id);

  return {
    totalModels: models.length,
    models
  };
}

async function fetchEpochAI() {
  const res = await fetchWithTimeout(ENDPOINTS.epoch, 25000);
  const text = await res.text();
  const rows = parseCSV(text);

  const drops = rows
    .map((r) => {
      const name = (r.Model || '').trim();
      const pubDate = (r['Publication date'] || '').trim();
      if (!name || !pubDate || !/^\d{4}-\d{2}-\d{2}/.test(pubDate)) return null;
      const params = toFiniteNumber(r.Parameters);
      const activeParams = toFiniteNumber(r['Active parameters']);
      const flop = toFiniteNumber(r['Training compute (FLOP)']);
      return {
        model: name,
        organization: (r.Organization || 'Unknown').trim(),
        orgLabel: normalizeOrg(r.Organization),
        publicationDate: pubDate.slice(0, 10),
        domain: (r.Domain || '').trim(),
        parameters: params,
        activeParameters: activeParams,
        trainingFlop: flop,
        frontierModel: /^true|yes|1$/i.test((r['Frontier model'] || '').trim()),
        openWeights: /^open|yes|true$/i.test((r['Open model weights?'] || '').trim()),
        accessibility: (r['Model accessibility'] || '').trim(),
        country: (r['Country (of organization)'] || '').trim(),
        link: (r.Link || '').trim(),
        abstract: (r.Abstract || '').replace(/\s+/g, ' ').trim().slice(0, 280)
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.publicationDate.localeCompare(a.publicationDate));

  return {
    totalModels: drops.length,
    recentDrops: drops.slice(0, 40)
  };
}

/**
 * Clean & tokenize model names to accurately match LMArena entries with OpenRouter pricing.
 */
function canonicalizeModelName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/^[^:]+:\s*/, '') // strip OpenRouter "Provider: " prefix
    .replace(/\([^)]*\)/g, ' ') // strip (High), (Non-Thinking), (0709), (Max)
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(preview|latest|exp|experimental|instruct|chat|it|beta|free|thinking|reasoning|high|medium|low|max|xhigh|non-thinking|20\d{6}|20\d{2}-\d{2}-\d{2}|\d{4})\b/g, ' ')
    .replace(/[-_.:/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCoreSlug(id) {
  const afterSlash = String(id || '').includes('/') ? id.split('/').slice(1).join('/') : id;
  return canonicalizeModelName(afterSlash);
}

function buildModelTokens(str) {
  return str.split(' ').filter(Boolean);
}

function matchScore(lmModel, orModel) {
  // Exclude noisy variants like :free, :exacto, :batch, :extended, :thinking
  const rawId = orModel.id.toLowerCase();
  if (rawId.includes(':free') || rawId.includes(':batch') || rawId.includes(':exacto')) return 0;

  const lmNorm = canonicalizeModelName(lmModel.model);
  const orNameNorm = canonicalizeModelName(orModel.name);
  const orSlugNorm = getCoreSlug(orModel.id);

  if (!lmNorm || (!orNameNorm && !orSlugNorm)) return 0;

  // Penalize mismatched tier words (mini, flash, nano, pro, opus, sonnet, haiku, lite, turbo, ultra, max)
  const tierWords = ['mini', 'flash', 'nano', 'lite', 'pro', 'opus', 'sonnet', 'haiku', 'ultra', 'air', 'turbo', 'coder', 'vision'];
  const lmSet = new Set(buildModelTokens(lmNorm));
  const orSet = new Set(buildModelTokens(orNameNorm || orSlugNorm));
  for (const tw of tierWords) {
    if (lmSet.has(tw) !== orSet.has(tw)) return 0;
  }

  // Require numeric version tokens to match if present (so gpt 5.2 doesn't match gpt 5.1)
  const extractVersions = (s) => (s.match(/\d+(?:\.\d+)?/g) || []).join(',');
  const lmVer = extractVersions(lmModel.model.toLowerCase().replace(/\([^)]*\)/g, ' '));
  const orVer = extractVersions(orModel.name.toLowerCase().replace(/\([^)]*\)/g, ' '));

  let score = 0;
  if (lmNorm === orNameNorm || lmNorm === orSlugNorm) {
    score = 100;
  } else if (lmVer && orVer && lmVer === orVer) {
    // Check token overlap
    let overlap = 0;
    for (const t of lmSet) if (orSet.has(t)) overlap++;
    const union = new Set([...lmSet, ...orSet]).size;
    const jaccard = union > 0 ? overlap / union : 0;
    if (jaccard >= 0.65) score = Math.round(jaccard * 90);
  } else if (!lmVer && !orVer) {
    let overlap = 0;
    for (const t of lmSet) if (orSet.has(t)) overlap++;
    const union = new Set([...lmSet, ...orSet]).size;
    const jaccard = union > 0 ? overlap / union : 0;
    if (jaccard >= 0.75) score = Math.round(jaccard * 80);
  }

  // Boost provider alignment
  if (score > 0 && lmModel.orgLabel && orModel.provider && lmModel.orgLabel === orModel.provider) {
    score += 12;
  }
  return score;
}

function buildParetoData(lmarenaModels, openrouterModels) {
  const paidOr = openrouterModels.filter(
    (m) => m.blendedPer1M !== null && m.blendedPer1M > 0 && m.blendedPer1M < 200
  );

  const usedOrIds = new Set();
  const points = [];

  for (const lm of lmarenaModels) {
    let best = null;
    let bestScore = 0;
    for (const orM of paidOr) {
      const s = matchScore(lm, orM);
      if (s > bestScore) {
        bestScore = s;
        best = orM;
      }
    }
    if (best && bestScore >= 65 && !usedOrIds.has(best.id)) {
      usedOrIds.add(best.id);
      points.push({
        id: `${lm.model}__${best.id}`,
        lmModel: lm.model,
        orId: best.id,
        orName: best.name,
        org: lm.orgLabel,
        rank: lm.rank,
        elo: lm.rating,
        blendedPer1M: best.blendedPer1M,
        inputPer1M: best.inputPer1M,
        outputPer1M: best.outputPer1M,
        contextLength: best.contextLength,
        isOpenWeight: best.isOpenWeight,
        license: lm.license,
        matchScore: bestScore
      });
    }
  }

  // Compute Pareto frontier: sort ascending by cost; keep points with strictly higher Elo
  const sortedByCost = [...points].sort((a, b) => a.blendedPer1M - b.blendedPer1M || b.elo - a.elo);
  let maxEloSoFar = -Infinity;
  const frontierIds = [];
  for (const pt of sortedByCost) {
    if (pt.elo > maxEloSoFar) {
      maxEloSoFar = pt.elo;
      frontierIds.push(pt.id);
    }
  }

  return {
    points: points.sort((a, b) => b.elo - a.elo),
    frontierIds
  };
}

async function fetchAllBenchmarks(onProgress = () => {}) {
  onProgress({ phase: 'benchmarks', message: 'Fetching LMArena, SWE-bench, OpenRouter & Epoch AI...' });
  const errors = [];

  const [lmRes, swRes, orRes, epRes] = await Promise.allSettled([
    fetchLMArena(),
    fetchSWEBench(),
    fetchOpenRouter(),
    fetchEpochAI()
  ]);

  const lmarena = lmRes.status === 'fulfilled' ? lmRes.value : (errors.push(`LMArena: ${lmRes.reason?.message}`), null);
  const swebench = swRes.status === 'fulfilled' ? swRes.value : (errors.push(`SWE-bench: ${swRes.reason?.message}`), null);
  const openrouter = orRes.status === 'fulfilled' ? orRes.value : (errors.push(`OpenRouter: ${orRes.reason?.message}`), null);
  const epoch = epRes.status === 'fulfilled' ? epRes.value : (errors.push(`Epoch AI: ${epRes.reason?.message}`), null);

  let pareto = null;
  if (lmarena && openrouter) {
    pareto = buildParetoData(lmarena.models, openrouter.models);
  }

  return {
    lmarena,
    swebench,
    openrouter,
    epoch,
    pareto,
    errors
  };
}

module.exports = {
  ENDPOINTS,
  parseCSV,
  fetchLMArena,
  fetchSWEBench,
  fetchOpenRouter,
  fetchEpochAI,
  buildParetoData,
  fetchAllBenchmarks
};
