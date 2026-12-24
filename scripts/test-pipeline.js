/**
 * End-to-End Backend Pipeline Verification Script (v2 — Artificial Analysis)
 * 1. Fetches live benchmarks from Artificial Analysis, LMArena, OpenRouter, and Epoch AI
 * 2. Validates Top 10 Intelligence, Families, Speed, Value, Cost, Latency & Pareto scatter
 * 3. Fetches/reuses news summaries (pass --fresh-news to force re-scrape all feeds)
 * 4. Regenerates Hourly Executive Brief via local agy.exe citing Artificial Analysis leaders
 * 5. Persists clean v2 payload to data/cache.json (zero SWE-bench references)
 */

const { fetchAllBenchmarks } = require('../electron/services/benchmarksFetcher');
const { fetchAllMarkets } = require('../electron/services/marketsFetcher');
const { fetchNews } = require('../electron/services/newsFetcher');
const { resolveAgyPath, summarizeArticles, generateHourlyBrief } = require('../electron/services/antigravitySummarizer');
const { loadCache, saveCache, CACHE_PATH } = require('../electron/services/store');

const freshNews = process.argv.includes('--fresh-news');

function assertNoNaN(label, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid numeric value for ${label}: ${value}`);
  }
}

async function main() {
  const start = Date.now();
  console.log('=== SIGNALDECK v2 E2E PIPELINE TEST ===');
  console.log('Resolved agy.exe:', await resolveAgyPath());

  // 1. Live Benchmarks
  console.log('\n[1/4] Fetching live benchmarks...');
  const bench = await fetchAllBenchmarks((p) => console.log('  ->', p.message));
  if (bench.errors.length) {
    console.warn('  Benchmark warnings:', bench.errors);
  }

  const aa = bench.artificialAnalysis;
  if (!aa || !aa.meta || aa.meta.totalModels < 50) {
    throw new Error(`Artificial Analysis returned insufficient models: ${aa?.meta?.totalModels}`);
  }
  if (aa.top10Intelligence.length !== 10) {
    throw new Error(`Expected 10 top10Intelligence models, got ${aa.top10Intelligence.length}`);
  }
  if (aa.top10Families.length !== 10) {
    throw new Error(`Expected 10 top10Families models, got ${aa.top10Families.length}`);
  }
  if (aa.scatterModels.length === 0) {
    throw new Error('Artificial Analysis scatterModels is empty!');
  }

  console.log(
    `  Artificial Analysis: ${aa.meta.totalModels} models (${aa.meta.totalFamilies} families, ${aa.meta.indexVersion})`
  );
  console.log(
    `  Coverage: speed=${aa.meta.withSpeedCount}, price=${aa.meta.withPriceCount}, latency=${aa.meta.withLatencyCount}, paretoCost=${aa.meta.paretoCostCount}, paretoSpeed=${aa.meta.paretoSpeedCount}`
  );
  console.log('  Top 10 Intelligence Index:');
  aa.top10Intelligence.forEach((m) => {
    assertNoNaN(`aa:${m.shortName}:iq`, m.intelligenceIndex);
    if (m.outputSpeed !== null) assertNoNaN(`aa:${m.shortName}:speed`, m.outputSpeed);
    if (m.blendedPrice !== null) assertNoNaN(`aa:${m.shortName}:blendedPrice`, m.blendedPrice);
    if (m.ttft !== null) assertNoNaN(`aa:${m.shortName}:ttft`, m.ttft);
    const spd = m.outputSpeed !== null ? `${m.outputSpeed} t/s` : 'n/a';
    const cost = m.blendedPrice !== null ? `$${m.blendedPrice}/1M` : 'n/a';
    const ttft = m.ttft !== null ? `${m.ttft}s` : 'n/a';
    const ctx = m.contextWindow ? `${Math.round(m.contextWindow / 1000)}K` : 'n/a';
    console.log(
      `    #${String(m.rank).padStart(2, '0')} ${m.shortName.padEnd(28)} [${m.creator.padEnd(9)}] IQ=${m.intelligenceIndex.toFixed(1)} | ${spd.padStart(9)} | ${cost.padStart(9)} | TTFT=${ttft.padStart(6)} | ctx=${ctx}`
    );
  });

  console.log('  Top 3 Speed (IQ>=35):');
  aa.top10Speed.slice(0, 3).forEach((m) => {
    console.log(`    #${m.rank} ${m.shortName} — ${m.outputSpeed} tok/s (IQ ${m.intelligenceIndex})`);
  });

  console.log('  Top 3 Value (IQ>=35):');
  aa.top10Value.slice(0, 3).forEach((m) => {
    console.log(`    #${m.rank} ${m.shortName} — score ${m.valueScore} (IQ ${m.intelligenceIndex} @ $${m.blendedPrice}/1M)`);
  });

  if (!bench.lmarena || bench.lmarena.totalModels === 0) {
    throw new Error('Arena.ai returned zero models!');
  }
  if (bench.lmarena.sourceId !== 'lmarena-ai/leaderboard-dataset') {
    throw new Error(`Unexpected Arena.ai sourceId: ${bench.lmarena.sourceId}`);
  }
  if (!bench.lmarena.boards?.styleControl || !bench.lmarena.boards?.raw) {
    throw new Error('Arena.ai missing styleControl or raw board!');
  }
  console.log(
    `  Arena.ai Official: SC=${bench.lmarena.boards.styleControl.totalModels} models (${bench.lmarena.boards.styleControl.snapshotDate}), RAW=${bench.lmarena.boards.raw.totalModels} models (${bench.lmarena.boards.raw.snapshotDate})`
  );
  console.log('    Style Ctrl Top 6:', bench.lmarena.boards.styleControl.models.slice(0, 6).map((m) => `#${m.rank} ${m.model} (${m.rating})`).join(' | '));
  console.log('    Raw Elo Top 6:   ', bench.lmarena.boards.raw.models.slice(0, 6).map((m) => `#${m.rank} ${m.model} (${m.rating})`).join(' | '));

  if (!bench.openrouter || bench.openrouter.totalModels === 0) {
    throw new Error('OpenRouter returned zero models!');
  }
  const orAliasLeak = bench.openrouter.models.find((m) => m.id.startsWith('~') || /:batch$/i.test(m.id));
  if (orAliasLeak) {
    throw new Error(`OpenRouter alias/variant leak detected: ${orAliasLeak.id}`);
  }
  console.log(`  OpenRouter: ${bench.openrouter.totalModels} total (${bench.openrouter.distinctModels} distinct), latest=${bench.openrouter.latestDate}`);
  console.log('    Newest 6:', bench.openrouter.models.slice(0, 6).map((m) => `${m.createdAt?.slice(5, 10)} ${m.name}`).join(' | '));

  if (!bench.epoch || bench.epoch.totalModels === 0) {
    throw new Error('Epoch AI returned zero models!');
  }
  const badEpochLink = bench.epoch.recentDrops.find((d) => d.link && /\s/.test(d.link));
  if (badEpochLink) {
    throw new Error(`Epoch AI multi-URL/whitespace link leak on ${badEpochLink.model}: ${badEpochLink.link}`);
  }
  console.log(`  Epoch AI: ${bench.epoch.totalModels} models (latest=${bench.epoch.latestDate}, source=${bench.epoch.source})`);
  console.log('    Newest 6:', bench.epoch.recentDrops.slice(0, 6).map((d) => `${d.publicationDate.slice(5)} ${d.model}`).join(' | '));

  // 1b. Live Markets (Crypto + Tech Stocks)
  console.log('\n[1b/4] Fetching live Tech Stocks & Crypto...');
  const marketsRes = await fetchAllMarkets((p) => console.log('  ->', p.message));
  if (marketsRes.errors.length) {
    console.warn('  Market warnings:', marketsRes.errors);
  }
  if (!marketsRes.crypto || marketsRes.crypto.length !== 4) {
    throw new Error(`Expected 4 crypto assets (BTC, ETH, SOL, XRP), got ${marketsRes.crypto?.length}`);
  }
  if (!marketsRes.stocks || marketsRes.stocks.length < 8) {
    throw new Error(`Expected >=8 tech stocks, got ${marketsRes.stocks?.length}`);
  }
  console.log(`  Crypto (${marketsRes.crypto.length}):`);
  marketsRes.crypto.forEach((c) => {
    assertNoNaN(`crypto:${c.symbol}:price`, c.price);
    console.log(
      `    ${c.symbol.padEnd(4)} (${c.name.padEnd(8)}) — $${c.price} | 24h=${c.change24h}% | 7d=${c.change7d}% | spark=${c.sparkline?.length || 0} [${c.source}]`
    );
  });
  console.log(`  Tech Stocks (${marketsRes.stocks.length}):`);
  marketsRes.stocks.forEach((s) => {
    assertNoNaN(`stock:${s.symbol}:price`, s.price);
    console.log(
      `    ${s.symbol.padEnd(5)} (${s.name.padEnd(9)}) — $${s.price} | 1d=${s.change1d}% | 5d=${s.change5d}% | spark=${s.sparkline?.length || 0}`
    );
  });

  // 2 & 3. News (reuse existing summarized cache unless --fresh-news)
  const cache = loadCache();
  let articles = Array.isArray(cache.news) ? cache.news : [];
  let sumStats = { newlySummarizedCount: 0, reusedCount: articles.length, fallbackCount: 0, errors: [] };
  let feedCounts = cache.stats?.feedCounts || {};

  if (freshNews || articles.length === 0) {
    console.log('\n[2/4] Fetching 5 live news feeds & scraping article bodies...');
    const newsRes = await fetchNews({ limit: 15 }, (p) => console.log('  ->', p.message));
    feedCounts = newsRes.feedCounts;
    console.log('  Feed counts:', feedCounts);
    console.log('\n[3/4] Running local agy.exe batched summarization...');
    const sumRes = await summarizeArticles(newsRes.articles, articles, (p) => console.log('  ->', p.message));
    articles = sumRes.articles;
    sumStats = sumRes;
    console.log(`  Summary stats: new=${sumRes.newlySummarizedCount}, reused=${sumRes.reusedCount}, fallback=${sumRes.fallbackCount}`);
  } else {
    console.log(`\n[2-3/4] Reusing ${articles.length} cached summarized articles (pass --fresh-news to re-scrape).`);
  }

  // 4. Regenerate Hourly Brief citing Artificial Analysis
  console.log('\n[4/4] Generating Hourly Executive Brief via agy.exe (Artificial Analysis)...');
  const mergedBench = {
    artificialAnalysis: bench.artificialAnalysis,
    lmarena: bench.lmarena,
    openrouter: bench.openrouter,
    epoch: bench.epoch
  };
  const brief = await generateHourlyBrief(articles, mergedBench, (p) => console.log('  ->', p.message));
  console.log('  Hourly Brief:');
  console.log(JSON.stringify(brief, null, 2));

  // Verify zero SWE-bench remnants
  if ('swebench' in mergedBench || 'pareto' in mergedBench) {
    throw new Error('Legacy swebench/pareto key still present in mergedBench!');
  }

  const nowIso = new Date().toISOString();
  cache.version = 2;
  cache.lastUpdated = nowIso;
  cache.lastBenchmarksUpdated = nowIso;
  if (freshNews || !cache.lastNewsUpdated) cache.lastNewsUpdated = nowIso;
  cache.lastBriefUpdated = nowIso;
  cache.benchmarks = mergedBench;
  cache.markets = {
    crypto: marketsRes.crypto,
    stocks: marketsRes.stocks,
    fetchedAt: marketsRes.fetchedAt
  };
  cache.news = articles;
  cache.hourlyBrief = brief;
  cache.stats = {
    lastRefreshDurationMs: Date.now() - start,
    lastErrors: [...bench.errors, ...marketsRes.errors, ...(sumStats.errors || [])],
    newlySummarizedCount: sumStats.newlySummarizedCount,
    reusedCount: sumStats.reusedCount,
    fallbackCount: sumStats.fallbackCount,
    feedCounts
  };
  saveCache(cache);
  console.log(`\nSaved verified v2 cache to ${CACHE_PATH} in ${((Date.now() - start) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error('\nPIPELINE TEST FAILED:', err);
  process.exit(1);
});
