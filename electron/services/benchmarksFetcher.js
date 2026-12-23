/**
 * Live benchmark fetchers & parsers for:
 *  - Artificial Analysis Leaderboard (Intelligence Index v5.1, Speed, Latency, Cost, Sub-Benchmarks)
 *  - LMArena text leaderboard CSV (human-preference Elo cross-check)
 *  - OpenRouter models API (recent model drops & pricing)
 *  - Epoch AI notable models CSV (RFC-4180 multiline-safe parser)
 */

const ENDPOINTS = {
  artificialAnalysis: 'https://artificialanalysis.ai/leaderboards/models',
  lmarena: 'https://raw.githubusercontent.com/arielshakaramiro/llm-leaderboard-tracker/main/data/text.csv',
  openrouter: 'https://openrouter.ai/api/v1/models',
  epoch: 'https://epoch.ai/data/notable_ai_models.csv'
};

const FETCH_TIMEOUT_MS = 25000;
const conditionalCache = new Map();

async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS, accept = 'application/json, text/csv, text/plain, */*', extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: accept,
        ...extraHeaders
      }
    });
    if (res.status === 304) return res;
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * RFC-4180 compliant slice-based CSV parser that properly handles quoted fields
 * containing commas, escaped quotes (""), and embedded newlines without char-by-char concatenation.
 */
function parseCSV(text) {
  const rows = [];
  let row = [];
  const len = text.length;
  let i = 0;

  while (i < len) {
    let field = '';
    if (text.charCodeAt(i) === 34 /* " */) {
      i++;
      let start = i;
      let parts = null;
      while (i < len) {
        const nextQuote = text.indexOf('"', i);
        if (nextQuote === -1) {
          i = len;
          break;
        }
        if (nextQuote + 1 < len && text.charCodeAt(nextQuote + 1) === 34) {
          if (!parts) parts = [];
          parts.push(text.slice(start, nextQuote));
          i = nextQuote + 2;
          start = i;
        } else {
          if (parts) {
            parts.push(text.slice(start, nextQuote));
            field = parts.join('"');
          } else {
            field = text.slice(start, nextQuote);
          }
          i = nextQuote + 1;
          break;
        }
      }
      if (i === len && !field) {
        field = parts ? parts.join('"') + text.slice(start) : text.slice(start);
      }
      // Advance to next delimiter or newline
      while (i < len) {
        const cc = text.charCodeAt(i);
        if (cc === 44 /* , */ || cc === 13 /* \r */ || cc === 10 /* \n */) break;
        i++;
      }
    } else {
      const start = i;
      while (i < len) {
        const cc = text.charCodeAt(i);
        if (cc === 44 || cc === 13 || cc === 10) break;
        i++;
      }
      field = text.slice(start, i);
    }

    row.push(field);

    if (i >= len) {
      if (row.length > 1 || row[0] !== '') rows.push(row);
      break;
    }
    const delim = text.charCodeAt(i);
    if (delim === 44 /* , */) {
      i++;
      if (i === len) {
        row.push('');
        rows.push(row);
      }
    } else {
      if (delim === 13 /* \r */ && i + 1 < len && text.charCodeAt(i + 1) === 10 /* \n */) {
        i += 2;
      } else {
        i++;
      }
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    }
  }

  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().replace(/^\uFEFF/, ''));
  const headerLen = header.length;
  const result = new Array(Math.max(0, rows.length - 1));
  let outIdx = 0;
  for (let r = 1; r < rows.length; r++) {
    const vals = rows[r];
    if (vals.length === 1 && vals[0] === '') continue;
    const obj = {};
    for (let c = 0; c < headerLen; c++) {
      obj[header[c]] = vals[c] !== undefined ? vals[c] : '';
    }
    result[outIdx++] = obj;
  }
  result.length = outIdx;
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

function isNum(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

function toFiniteNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function numOrNull(val, decimals = 1) {
  const n = toFiniteNumber(val);
  if (n === null) return null;
  const f = Math.pow(10, decimals);
  return Math.round(n * f) / f;
}

function pctOrNull(val) {
  const n = toFiniteNumber(val);
  if (n === null) return null;
  // AA sub-benchmark scores are decimals in 0..1 (e.g. 0.4876 -> 48.8)
  const scaled = n <= 1.01 ? n * 100 : n;
  return round1(scaled);
}

/**
 * Extracts a balanced JSON array starting at `startIndex` (which must be '[').
 */
function extractJsonArray(text, startIndex) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          return text.slice(startIndex, i + 1);
        }
      }
    }
  }
  return null;
}

/**
 * Fetches & parses live Artificial Analysis leaderboard models directly from the
 * Next.js RSC payload on artificialanalysis.ai/leaderboards/models (zero API key required).
 */
async function fetchArtificialAnalysis() {
  const res = await fetchWithTimeout(
    ENDPOINTS.artificialAnalysis,
    30000,
    'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
  );
  const html = await res.text();

  const chunks = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    try {
      chunks.push(JSON.parse('"' + match[1] + '"'));
    } catch {
      // skip malformed chunk
    }
  }
  const full = chunks.join('\n');
  if (!full) {
    throw new Error('Artificial Analysis page contained no Next.js RSC payload');
  }

  // Locate the models array containing modelCreatorName
  let searchPos = 0;
  let rawModels = null;
  while ((searchPos = full.indexOf('"modelCreatorName"', searchPos)) !== -1) {
    const start = full.lastIndexOf('[{"id":', searchPos);
    if (start >= 0) {
      const jsonStr = extractJsonArray(full, start);
      if (jsonStr) {
        try {
          const parsed = JSON.parse(jsonStr);
          if (Array.isArray(parsed) && parsed.length >= 20 && parsed.some((x) => isNum(x?.intelligenceIndex))) {
            rawModels = parsed;
            break;
          }
        } catch {
          // try next occurrence
        }
      }
    }
    searchPos += 20;
  }

  if (!rawModels) {
    throw new Error('Could not locate Artificial Analysis models JSON array in RSC payload');
  }

  // Detect index version label if present in page copy
  const verMatch = full.match(/Intelligence Index (v\d+(?:\.\d+)*)/);
  const indexVersion = verMatch ? `Intelligence Index ${verMatch[1]}` : 'Intelligence Index v5.1';

  const normalized = rawModels
    .filter((m) => m && !m.deprecated && isNum(toFiniteNumber(m.intelligenceIndex)))
    .map((m) => {
      const iq = round1(Number(m.intelligenceIndex));
      const priceInput = numOrNull(m.price1mInputTokens, 3);
      const priceOutput = numOrNull(m.price1mOutputTokens, 3);
      const blendedPrice =
        priceInput !== null && priceOutput !== null
          ? round2((3 * priceInput + priceOutput) / 4)
          : null;
      const ttftRaw = toFiniteNumber(m.timeToFirstAnswerToken ?? m.timeToFirstToken);
      const timePerTaskSec = toFiniteNumber(m.intelligenceIndexTimePerTask);
      const outputSpeed = numOrNull(m.outputSpeed, 1);
      const creatorRaw = m.modelCreatorName || 'Unknown';
      const creator = normalizeOrg(creatorRaw);

      return {
        id: String(m.id || m.shortName || m.name),
        name: String(m.name || m.shortName || 'Unknown'),
        shortName: String(m.shortName || m.name || 'Unknown'),
        releaseSlug: String(m.release?.slug || m.shortName || m.name),
        releaseName: String(m.release?.name || m.shortName || m.name),
        creator: creatorRaw,
        orgLabel: creator,
        creatorColor: m.modelCreatorColor || '#FF4D1C',
        creatorLogo: m.modelCreatorLogo
          ? m.modelCreatorLogo.startsWith('http')
            ? m.modelCreatorLogo
            : `https://artificialanalysis.ai${m.modelCreatorLogo}`
          : null,
        intelligenceIndex: iq,
        omniscience: numOrNull(m.omniscience, 1),
        outputSpeed: outputSpeed !== null && outputSpeed > 0 ? outputSpeed : null,
        ttft: ttftRaw !== null && ttftRaw > 0 ? round1(ttftRaw) : null,
        priceInput,
        priceOutput,
        blendedPrice,
        valueScore:
          blendedPrice !== null && blendedPrice > 0
            ? round1(iq / Math.sqrt(blendedPrice))
            : null,
        costPerTask: numOrNull(m.intelligenceIndexCostPerTask, 2),
        timePerTaskMin: timePerTaskSec !== null && timePerTaskSec > 0 ? round1(timePerTaskSec / 60) : null,
        contextWindow: numOrNull(m.contextWindowTokens, 0),
        isReasoning: Boolean(m.isReasoning),
        isOpenWeights: Boolean(m.isOpenWeights),
        priceClass: m.priceClass || null,
        subScores: {
          frontierCode: pctOrNull(m.scores?.['frontiercode-2-0']),
          terminalBench: pctOrNull(m.scores?.['terminalbench-4-1']),
          hleDiamond: pctOrNull(m.scores?.['hle-diamond']),
          frontierPhysics: pctOrNull(m.scores?.['frontierphysics']),
          automationBench: pctOrNull(m.scores?.['automationbench-aa']),
          gdpVal: numOrNull(m.scores?.['gdpval-aa-normalized'], 0)
        }
      };
    })
    .sort((a, b) => b.intelligenceIndex - a.intelligenceIndex);

  if (normalized.length === 0) {
    throw new Error('Artificial Analysis parsed zero non-deprecated models with intelligenceIndex');
  }

  // Deduplicated best variant per model family
  const familyMap = new Map();
  for (const m of normalized) {
    const key = m.releaseSlug.toLowerCase();
    if (!familyMap.has(key) || m.intelligenceIndex > familyMap.get(key).intelligenceIndex) {
      familyMap.set(key, m);
    }
  }
  const byFamily = Array.from(familyMap.values()).sort(
    (a, b) => b.intelligenceIndex - a.intelligenceIndex
  );

  // Capable floor so tiny weak models don't dominate speed/cost/latency rankings
  const capableFloor = 35;
  const capable = normalized.filter((m) => m.intelligenceIndex >= capableFloor);
  const pool = capable.length >= 15 ? capable : normalized;

  const withRanks = (arr) => arr.map((m, i) => ({ ...m, rank: i + 1 }));

  const top10Intelligence = withRanks(normalized.slice(0, 10));
  const top10Families = withRanks(byFamily.slice(0, 10));
  const top10Speed = withRanks(
    pool
      .filter((m) => isNum(m.outputSpeed) && m.outputSpeed > 0)
      .sort((a, b) => b.outputSpeed - a.outputSpeed)
      .slice(0, 10)
  );
  const top10Value = withRanks(
    pool
      .filter((m) => isNum(m.valueScore) && isNum(m.blendedPrice) && m.blendedPrice > 0)
      .sort((a, b) => b.valueScore - a.valueScore)
      .slice(0, 10)
  );
  const top10Cost = withRanks(
    pool
      .filter((m) => isNum(m.blendedPrice) && m.blendedPrice > 0)
      .sort((a, b) => a.blendedPrice - b.blendedPrice || b.intelligenceIndex - a.intelligenceIndex)
      .slice(0, 10)
  );
  const top10Latency = withRanks(
    pool
      .filter((m) => isNum(m.ttft) && m.ttft > 0)
      .sort((a, b) => a.ttft - b.ttft)
      .slice(0, 10)
  );

  // Build scatter dataset (top 35 capable distinct families or top variants with price or speed)
  const scatterBase = byFamily
    .filter((m) => (isNum(m.blendedPrice) && m.blendedPrice > 0) || (isNum(m.outputSpeed) && m.outputSpeed > 0))
    .slice(0, 35);

  // Pareto frontier on COST (low blendedPrice + high intelligenceIndex)
  const costSorted = [...scatterBase]
    .filter((m) => isNum(m.blendedPrice) && m.blendedPrice > 0)
    .sort((a, b) => a.blendedPrice - b.blendedPrice || b.intelligenceIndex - a.intelligenceIndex);
  const paretoCostSet = new Set();
  let maxIqForCost = -Infinity;
  for (const m of costSorted) {
    if (m.intelligenceIndex > maxIqForCost) {
      maxIqForCost = m.intelligenceIndex;
      paretoCostSet.add(m.id);
    }
  }

  // Pareto frontier on SPEED (high outputSpeed + high intelligenceIndex)
  const speedSorted = [...scatterBase]
    .filter((m) => isNum(m.outputSpeed) && m.outputSpeed > 0)
    .sort((a, b) => b.outputSpeed - a.outputSpeed || b.intelligenceIndex - a.intelligenceIndex);
  const paretoSpeedSet = new Set();
  let maxIqForSpeed = -Infinity;
  for (const m of speedSorted) {
    if (m.intelligenceIndex > maxIqForSpeed) {
      maxIqForSpeed = m.intelligenceIndex;
      paretoSpeedSet.add(m.id);
    }
  }

  const scatterModels = scatterBase.map((m) => ({
    ...m,
    isParetoCost: paretoCostSet.has(m.id),
    isParetoSpeed: paretoSpeedSet.has(m.id)
  }));

  // Keep top 80 by intelligence PLUS any model referenced by top10* or scatterModels
  // so disk dehydration in store.js stays 100% lossless with zero orphaned IDs.
  const rankedModels = withRanks(normalized);
  const rankMap = new Map(rankedModels.map((m) => [m.id, m]));
  const keptIds = new Set(rankedModels.slice(0, 80).map((m) => m.id));
  for (const list of [
    top10Intelligence,
    top10Families,
    top10Speed,
    top10Value,
    top10Cost,
    top10Latency,
    scatterModels
  ]) {
    for (const item of list) {
      if (item?.id) keptIds.add(item.id);
    }
  }
  const models = Array.from(keptIds)
    .map((id) => rankMap.get(id))
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank);

  return {
    meta: {
      source: 'Artificial Analysis',
      url: ENDPOINTS.artificialAnalysis,
      indexVersion,
      totalModels: normalized.length,
      totalFamilies: byFamily.length,
      withSpeedCount: normalized.filter((m) => isNum(m.outputSpeed)).length,
      withPriceCount: normalized.filter((m) => isNum(m.blendedPrice)).length,
      withLatencyCount: normalized.filter((m) => isNum(m.ttft)).length,
      paretoCostCount: paretoCostSet.size,
      paretoSpeedCount: paretoSpeedSet.size,
      fetchedAt: new Date().toISOString()
    },
    top10Intelligence,
    top10Families,
    top10Speed,
    top10Value,
    top10Cost,
    top10Latency,
    scatterModels,
    models
  };
}

async function fetchLMArena() {
  const cached = conditionalCache.get(ENDPOINTS.lmarena);
  const headers = {};
  if (cached?.etag) headers['If-None-Match'] = cached.etag;
  if (cached?.lastModified) headers['If-Modified-Since'] = cached.lastModified;

  const res = await fetchWithTimeout(ENDPOINTS.lmarena, 25000, 'text/csv, text/plain, */*', headers);
  if (res.status === 304 && cached?.data) {
    return cached.data;
  }
  const text = await res.text();
  const rows = parseCSV(text);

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
      rating: round1(rating),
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
    .sort((a, b) => b.rating - a.rating || a.rank - b.rank)
    .map((m, idx) => {
      const rank = m.rank > 0 ? m.rank : idx + 1;
      const prev = prevMap.get(m.model);
      const deltaRating = prev ? round1(m.rating - prev.rating) : null;
      const deltaRank = prev && prev.rank > 0 ? prev.rank - rank : null;
      return {
        ...m,
        rank,
        ci:
          m.ratingLower !== null && m.ratingUpper !== null
            ? round1((m.ratingUpper - m.ratingLower) / 2)
            : null,
        deltaRating,
        deltaRank,
        isNew: !prev && prevDate !== null
      };
    });

  const payload = {
    snapshotDate: latestDate,
    previousDate: prevDate,
    totalModels: latest.length,
    models: latest
  };
  conditionalCache.set(ENDPOINTS.lmarena, {
    etag: res.headers.get('etag') || null,
    lastModified: res.headers.get('last-modified') || null,
    data: payload
  });
  return payload;
}

async function fetchOpenRouter() {
  const res = await fetchWithTimeout(ENDPOINTS.openrouter, 20000);
  const json = await res.json();
  if (!Array.isArray(json.data)) {
    throw new Error('OpenRouter API missing data array');
  }

  const allModels = json.data
    .map((m) => {
      const promptPerTok = toFiniteNumber(m.pricing?.prompt);
      const completionPerTok = toFiniteNumber(m.pricing?.completion);
      const inputPer1M = promptPerTok !== null && promptPerTok >= 0 ? promptPerTok * 1_000_000 : null;
      const outputPer1M = completionPerTok !== null && completionPerTok >= 0 ? completionPerTok * 1_000_000 : null;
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
        createdTs: createdMs || 0
      };
    })
    .filter((m) => m.id)
    .sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0));

  return {
    totalModels: allModels.length,
    models: allModels.slice(0, 30)
  };
}

async function fetchEpochAI() {
  const cached = conditionalCache.get(ENDPOINTS.epoch);
  const headers = {};
  if (cached?.etag) headers['If-None-Match'] = cached.etag;
  if (cached?.lastModified) headers['If-Modified-Since'] = cached.lastModified;

  const res = await fetchWithTimeout(ENDPOINTS.epoch, 25000, 'text/csv, text/plain, */*', headers);
  if (res.status === 304 && cached?.data) {
    return cached.data;
  }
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

  const payload = {
    totalModels: drops.length,
    recentDrops: drops.slice(0, 40)
  };
  conditionalCache.set(ENDPOINTS.epoch, {
    etag: res.headers.get('etag') || null,
    lastModified: res.headers.get('last-modified') || null,
    data: payload
  });
  return payload;
}

async function fetchAllBenchmarks(onProgress = () => {}) {
  onProgress({
    phase: 'benchmarks',
    message: 'Pulling Artificial Analysis, LMArena, OpenRouter & Epoch AI...'
  });
  const errors = [];

  const [aaRes, lmRes, orRes, epRes] = await Promise.allSettled([
    fetchArtificialAnalysis(),
    fetchLMArena(),
    fetchOpenRouter(),
    fetchEpochAI()
  ]);

  const artificialAnalysis =
    aaRes.status === 'fulfilled'
      ? aaRes.value
      : (errors.push(`Artificial Analysis: ${aaRes.reason?.message}`), null);
  const lmarena =
    lmRes.status === 'fulfilled'
      ? lmRes.value
      : (errors.push(`LMArena: ${lmRes.reason?.message}`), null);
  const openrouter =
    orRes.status === 'fulfilled'
      ? orRes.value
      : (errors.push(`OpenRouter: ${orRes.reason?.message}`), null);
  const epoch =
    epRes.status === 'fulfilled'
      ? epRes.value
      : (errors.push(`Epoch AI: ${epRes.reason?.message}`), null);

  return {
    artificialAnalysis,
    lmarena,
    openrouter,
    epoch,
    errors
  };
}

module.exports = {
  ENDPOINTS,
  parseCSV,
  fetchArtificialAnalysis,
  fetchLMArena,
  fetchOpenRouter,
  fetchEpochAI,
  fetchAllBenchmarks
};
