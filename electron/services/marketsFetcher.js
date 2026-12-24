/**
 * Live zero-API-key Markets Fetcher:
 *  - Crypto: BTC, ETH, SOL, XRP via CoinGecko (with Binance 24hr fallback)
 *  - Equities: NVDA, AAPL, MSFT, GOOGL, AMZN, META, AMD, TSLA, AVGO, TSM, ANT, ALV.DE, SIE.DE, SAP.DE via Yahoo Finance v8
 */

const CRYPTO_IDS = ['bitcoin', 'ethereum', 'solana', 'ripple'];
const CRYPTO_META = {
  bitcoin: {
    symbol: 'BTC',
    name: 'Bitcoin',
    pair: 'BTCUSDT',
    logoUrl: 'https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png?1696501400'
  },
  ethereum: {
    symbol: 'ETH',
    name: 'Ethereum',
    pair: 'ETHUSDT',
    logoUrl: 'https://coin-images.coingecko.com/coins/images/279/large/ethereum.png?1696501628'
  },
  solana: {
    symbol: 'SOL',
    name: 'Solana',
    pair: 'SOLUSDT',
    logoUrl: 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png?1718769756'
  },
  ripple: {
    symbol: 'XRP',
    name: 'XRP',
    pair: 'XRPUSDT',
    logoUrl: 'https://coin-images.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png?1696501442'
  }
};

const TECH_STOCKS = [
  { symbol: 'NVDA', name: 'Nvidia', domain: 'nvidia.com' },
  { symbol: 'AAPL', name: 'Apple', domain: 'apple.com' },
  { symbol: 'MSFT', name: 'Microsoft', domain: 'microsoft.com' },
  { symbol: 'GOOGL', name: 'Alphabet', domain: 'abc.xyz' },
  { symbol: 'AMZN', name: 'Amazon', domain: 'amazon.com' },
  { symbol: 'META', name: 'Meta', domain: 'meta.com' },
  { symbol: 'AMD', name: 'AMD', domain: 'amd.com' },
  { symbol: 'TSLA', name: 'Tesla', domain: 'tesla.com' },
  { symbol: 'AVGO', name: 'Broadcom', domain: 'broadcom.com' },
  { symbol: 'TSM', name: 'TSMC', domain: 'tsmc.com' },
  {
    symbol: 'ANT',
    name: 'Anthropic',
    domain: 'anthropic.com',
    logoUrl: 'https://artificialanalysis.ai/img/logos/anthropic.svg'
  },
  { symbol: 'ALV.DE', name: 'Allianz SE', domain: 'allianz.com' },
  { symbol: 'SIE.DE', name: 'Siemens AG', domain: 'siemens.com' },
  { symbol: 'SAP.DE', name: 'SAP SE', domain: 'sap.com' }
];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchJsonWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function round2(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

function toFinite(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function downsample(values, targetLen = 24) {
  const clean = (values || []).filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (clean.length <= targetLen) return clean.map((v) => Number(v.toPrecision(6)));
  const out = [];
  const step = (clean.length - 1) / (targetLen - 1);
  for (let i = 0; i < targetLen; i++) {
    const idx = Math.round(i * step);
    out.push(Number(clean[idx].toPrecision(6)));
  }
  return out;
}

async function fetchCryptoCoinGecko() {
  const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${CRYPTO_IDS.join(
    ','
  )}&sparkline=true&price_change_percentage=24h,7d`;
  const data = await fetchJsonWithTimeout(url, 12000);
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('CoinGecko returned empty array');
  }
  const byId = new Map(data.map((c) => [c.id, c]));
  return CRYPTO_IDS.map((id) => {
    const c = byId.get(id);
    if (!c) return null;
    const price = toFinite(c.current_price);
    if (price === null) return null;
    return {
      id: c.id,
      symbol: String(c.symbol || CRYPTO_META[id].symbol).toUpperCase(),
      name: c.name || CRYPTO_META[id].name,
      price,
      change24h: round2(toFinite(c.price_change_percentage_24h)),
      change7d: round2(toFinite(c.price_change_percentage_7d_in_currency)),
      marketCap: toFinite(c.market_cap),
      volume24h: toFinite(c.total_volume),
      high24h: toFinite(c.high_24h),
      low24h: toFinite(c.low_24h),
      logoUrl: c.image || CRYPTO_META[id].logoUrl,
      sparkline: downsample(c.sparkline_in_7d?.price || [], 24),
      source: 'coingecko'
    };
  }).filter(Boolean);
}

async function fetchCryptoBinanceFallback() {
  const symbolsParam = encodeURIComponent(JSON.stringify(CRYPTO_IDS.map((id) => CRYPTO_META[id].pair)));
  const url = `https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`;
  const data = await fetchJsonWithTimeout(url, 10000);
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('Binance returned empty array');
  }
  const byPair = new Map(data.map((d) => [d.symbol, d]));
  return CRYPTO_IDS.map((id) => {
    const meta = CRYPTO_META[id];
    const row = byPair.get(meta.pair);
    if (!row) return null;
    const price = toFinite(row.lastPrice);
    if (price === null) return null;
    return {
      id,
      symbol: meta.symbol,
      name: meta.name,
      price,
      change24h: round2(toFinite(row.priceChangePercent)),
      change7d: null,
      marketCap: null,
      volume24h: toFinite(row.quoteVolume),
      high24h: toFinite(row.highPrice),
      low24h: toFinite(row.lowPrice),
      logoUrl: meta.logoUrl,
      sparkline: [],
      source: 'binance'
    };
  }).filter(Boolean);
}

async function fetchCrypto() {
  try {
    return await fetchCryptoCoinGecko();
  } catch (err) {
    console.warn('[marketsFetcher] CoinGecko failed, falling back to Binance:', err.message);
    return await fetchCryptoBinanceFallback();
  }
}

function dateKeyForTz(unixSec, timeZone = 'America/New_York') {
  try {
    return new Date(unixSec * 1000).toLocaleDateString('en-CA', { timeZone });
  } catch {
    return new Date(unixSec * 1000).toISOString().slice(0, 10);
  }
}

async function fetchSingleStock(entry) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    entry.symbol
  )}?range=5d&interval=1h`;
  const json = await fetchJsonWithTimeout(url, 10000);
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`No chart result for ${entry.symbol}`);

  const meta = result.meta || {};
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const rawCloses = result.indicators?.quote?.[0]?.close || [];

  const points = [];
  for (let i = 0; i < rawCloses.length; i++) {
    const c = toFinite(rawCloses[i]);
    if (c !== null && c > 0) {
      points.push({ ts: timestamps[i] || 0, close: c });
    }
  }

  const price =
    toFinite(meta.regularMarketPrice) ??
    (points.length ? points[points.length - 1].close : null);
  if (price === null) throw new Error(`No valid price for ${entry.symbol}`);

  const chartPrevClose = toFinite(meta.chartPreviousClose);
  const metaPrevClose = toFinite(meta.previousClose);

  // 5-day change vs chartPreviousClose (or first close in range)
  const base5d = chartPrevClose || (points.length ? points[0].close : null);
  const change5d = base5d && base5d > 0 ? round2(((price - base5d) / base5d) * 100) : null;

  // 1-day change: prefer distinct meta.previousClose, else last close from prior trading day
  const exchangeTz = meta.exchangeTimezoneName || 'America/New_York';
  let prevDayClose = null;
  if (metaPrevClose && metaPrevClose > 0 && metaPrevClose !== chartPrevClose) {
    prevDayClose = metaPrevClose;
  } else if (points.length >= 2) {
    const latestDay = dateKeyForTz(points[points.length - 1].ts, exchangeTz);
    for (let i = points.length - 2; i >= 0; i--) {
      if (dateKeyForTz(points[i].ts, exchangeTz) !== latestDay) {
        prevDayClose = points[i].close;
        break;
      }
    }
  }
  const change1d =
    prevDayClose && prevDayClose > 0
      ? round2(((price - prevDayClose) / prevDayClose) * 100)
      : change5d;

  return {
    symbol: entry.symbol,
    name: entry.name,
    price: round2(price),
    change1d,
    change5d,
    dayHigh: round2(toFinite(meta.regularMarketDayHigh)),
    dayLow: round2(toFinite(meta.regularMarketDayLow)),
    volume: toFinite(meta.regularMarketVolume),
    currency: meta.currency || 'USD',
    logoUrl: entry.logoUrl || `https://assets.parqet.com/logos/symbol/${encodeURIComponent(entry.symbol)}?format=png`,
    fallbackLogoUrl: `https://www.google.com/s2/favicons?domain=${entry.domain}&sz=128`,
    sparkline: downsample(points.map((p) => p.close), 24)
  };
}

const STOCK_CONCURRENCY = 4;
const MARKETS_COOLDOWN_MS = 5000;
let inflightMarketsPromise = null;
let lastMarketsResult = null;
let lastMarketsAt = 0;

async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= items.length) break;
        try {
          results[idx] = { status: 'fulfilled', value: await fn(items[idx], idx) };
        } catch (reason) {
          results[idx] = { status: 'rejected', reason };
        }
      }
    })
  );
  return results;
}

async function fetchTechStocks() {
  const settled = await mapWithConcurrency(TECH_STOCKS, STOCK_CONCURRENCY, (s) => fetchSingleStock(s));
  const stocks = [];
  const errors = [];
  settled.forEach((res, idx) => {
    if (res.status === 'fulfilled') stocks.push(res.value);
    else errors.push(`${TECH_STOCKS[idx].symbol}: ${res.reason?.message}`);
  });
  if (stocks.length === 0) {
    throw new Error(`All tech stock fetches failed: ${errors.join('; ')}`);
  }
  return { stocks, errors };
}

async function fetchAllMarkets(onProgress = () => {}, { bypassCooldown = false } = {}) {
  if (!bypassCooldown && lastMarketsResult && Date.now() - lastMarketsAt < MARKETS_COOLDOWN_MS) {
    return lastMarketsResult;
  }
  if (inflightMarketsPromise) return inflightMarketsPromise;

  onProgress({ phase: 'markets', message: 'Fetching live Tech Stocks & Crypto (BTC, ETH, SOL, XRP)...' });
  inflightMarketsPromise = (async () => {
    const errors = [];
    const [cryptoRes, stocksRes] = await Promise.allSettled([fetchCrypto(), fetchTechStocks()]);

    const crypto =
      cryptoRes.status === 'fulfilled'
        ? cryptoRes.value
        : (errors.push(`Crypto: ${cryptoRes.reason?.message}`), []);

    let stocks = [];
    if (stocksRes.status === 'fulfilled') {
      stocks = stocksRes.value.stocks || [];
      if (stocksRes.value.errors?.length) {
        errors.push(...stocksRes.value.errors.map((e) => `Stock ${e}`));
      }
    } else {
      errors.push(`Stocks: ${stocksRes.reason?.message}`);
    }

    const result = {
      crypto,
      stocks,
      fetchedAt: new Date().toISOString(),
      errors
    };
    if (crypto.length > 0 || stocks.length > 0) {
      lastMarketsResult = result;
      lastMarketsAt = Date.now();
    }
    return result;
  })();

  try {
    return await inflightMarketsPromise;
  } finally {
    inflightMarketsPromise = null;
  }
}

module.exports = {
  CRYPTO_IDS,
  TECH_STOCKS,
  fetchCrypto,
  fetchTechStocks,
  fetchAllMarkets
};
