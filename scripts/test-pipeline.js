/**
 * End-to-End Backend Pipeline Verification Script
 * 1. Fetches live benchmarks from LMArena, SWE-bench, OpenRouter, and Epoch AI
 * 2. Computes Pareto Elo-vs-Cost frontier matches
 * 3. Fetches 5 live news feeds & scrapes article bodies
 * 4. Runs local Antigravity CLI (`agy.exe`) batched summarization + hourly brief
 * 5. Persists full verified payload to data/cache.json
 */

const { fetchAllBenchmarks } = require('../electron/services/benchmarksFetcher');
const { fetchNews } = require('../electron/services/newsFetcher');
const { resolveAgyPath, summarizeArticles, generateHourlyBrief } = require('../electron/services/antigravitySummarizer');
const { loadCache, saveCache, CACHE_PATH } = require('../electron/services/store');

function assertNoNaN(label, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid numeric value for ${label}: ${value}`);
  }
}

async function main() {
  const start = Date.now();
  console.log('=== SIGNALDECK E2E PIPELINE TEST ===');
  console.log('Resolved agy.exe:', resolveAgyPath());

  // 1. Live Benchmarks
  console.log('\n[1/4] Fetching live benchmarks...');
  const bench = await fetchAllBenchmarks((p) => console.log('  ->', p.message));
  if (bench.errors.length) {
    console.warn('  Benchmark warnings:', bench.errors);
  }

  if (!bench.lmarena || bench.lmarena.totalModels === 0) {
    throw new Error('LMArena returned zero models!');
  }
  console.log(`  LMArena: ${bench.lmarena.totalModels} models (snapshot ${bench.lmarena.snapshotDate}, prev ${bench.lmarena.previousDate})`);
  console.log('  Top 5 LMArena:');
  bench.lmarena.models.slice(0, 5).forEach((m) => {
    assertNoNaN(`lmarena:${m.model}:rating`, m.rating);
    const delta = m.deltaRating !== null ? ` (${m.deltaRating >= 0 ? '+' : ''}${m.deltaRating})` : '';
    console.log(`    #${m.rank} ${m.model} [${m.orgLabel}] — ${m.rating} Elo${delta}`);
  });

  const sweVerified = bench.swebench?.leaderboards?.Verified || [];
  if (sweVerified.length === 0) {
    throw new Error('SWE-bench Verified returned zero models!');
  }
  console.log(`  SWE-bench boards: ${Object.entries(bench.swebench.leaderboards).map(([k, v]) => `${k}=${v.length}`).join(', ')}`);
  console.log('  Top 5 SWE-bench Verified:');
  sweVerified.slice(0, 5).forEach((m) => {
    assertNoNaN(`swebench:${m.name}:resolved`, m.resolved);
    console.log(`    #${m.rank} ${m.name} [${m.org}] — ${m.resolved}% (${m.date})`);
  });

  if (!bench.openrouter || bench.openrouter.totalModels === 0) {
    throw new Error('OpenRouter returned zero models!');
  }
  console.log(`  OpenRouter: ${bench.openrouter.totalModels} models`);
  const priced = bench.openrouter.models.filter((m) => m.blendedPer1M !== null && m.blendedPer1M > 0);
  console.log(`  OpenRouter priced (>0): ${priced.length} models`);
  priced.slice(0, 3).forEach((m) => {
    assertNoNaN(`openrouter:${m.id}:blended`, m.blendedPer1M);
    console.log(`    ${m.id} — $${m.blendedPer1M}/1M blended | ${m.contextLength.toLocaleString()} ctx`);
  });

  if (!bench.epoch || bench.epoch.totalModels === 0) {
    throw new Error('Epoch AI returned zero models!');
  }
  console.log(`  Epoch AI: ${bench.epoch.totalModels} notable models parsed (RFC-4180 multiline-safe)`);
  console.log('  Top 5 Recent Epoch AI Drops:');
  bench.epoch.recentDrops.slice(0, 5).forEach((m) => {
    console.log(`    ${m.publicationDate} | ${m.model} (${m.orgLabel})`);
  });

  const paretoPts = bench.pareto?.points || [];
  const frontierIds = new Set(bench.pareto?.frontierIds || []);
  console.log(`  Pareto Joiner: ${paretoPts.length} matched Elo-vs-Cost points, ${frontierIds.size} on Pareto frontier`);
  if (paretoPts.length === 0) {
    throw new Error('Pareto joiner produced 0 matched points!');
  }
  paretoPts.filter((p) => frontierIds.has(p.id)).slice(0, 5).forEach((p) => {
    console.log(`    [FRONTIER] ${p.lmModel} -> ${p.orId}: ${p.elo} Elo @ $${p.blendedPer1M}/1M`);
  });

  // 2. News Fetch + Scrape
  console.log('\n[2/4] Fetching 5 live news feeds & scraping article bodies...');
  const newsRes = await fetchNews({ limit: 15 }, (p) => console.log('  ->', p.message));
  console.log('  Feed counts:', newsRes.feedCounts);
  if (newsRes.errors.length) console.warn('  News warnings:', newsRes.errors);
  const scrapedCount = newsRes.articles.filter((a) => a.bodyScraped).length;
  console.log(`  Selected: ${newsRes.articles.length} balanced articles (${scrapedCount} full article bodies scraped)`);

  // 3. Antigravity Summarization
  console.log('\n[3/4] Running local agy.exe batched summarization...');
  const cache = loadCache();
  const sumRes = await summarizeArticles(newsRes.articles, cache.news || [], (p) => console.log('  ->', p.message));
  console.log(`  Summary stats: new=${sumRes.newlySummarizedCount}, reused=${sumRes.reusedCount}, fallback=${sumRes.fallbackCount}`);
  if (sumRes.errors.length) console.warn('  Summarizer errors:', sumRes.errors);

  const sampleAgy = sumRes.articles.find((a) => a.summarizedBy === 'agy') || sumRes.articles[0];
  console.log('  Sample summarized article:');
  console.log(JSON.stringify({
    title: sampleAgy.title,
    source: sampleAgy.source,
    category: sampleAgy.category,
    signalScore: sampleAgy.signalScore,
    summarizedBy: sampleAgy.summarizedBy,
    whyItMatters: sampleAgy.whyItMatters,
    bullets: sampleAgy.bullets
  }, null, 2));

  // 4. Hourly Brief
  console.log('\n[4/4] Generating Hourly Executive Brief via agy.exe...');
  const mergedBench = {
    lmarena: bench.lmarena,
    swebench: bench.swebench,
    openrouter: bench.openrouter,
    epoch: bench.epoch,
    pareto: bench.pareto
  };
  const brief = await generateHourlyBrief(sumRes.articles, mergedBench, (p) => console.log('  ->', p.message));
  console.log('  Hourly Brief:');
  console.log(JSON.stringify(brief, null, 2));

  // Persist to cache.json
  const nowIso = new Date().toISOString();
  cache.lastUpdated = nowIso;
  cache.lastBenchmarksUpdated = nowIso;
  cache.lastNewsUpdated = nowIso;
  cache.lastBriefUpdated = nowIso;
  cache.benchmarks = mergedBench;
  cache.news = sumRes.articles;
  cache.hourlyBrief = brief;
  cache.stats = {
    lastRefreshDurationMs: Date.now() - start,
    lastErrors: [...bench.errors, ...newsRes.errors, ...sumRes.errors],
    newlySummarizedCount: sumRes.newlySummarizedCount,
    reusedCount: sumRes.reusedCount,
    fallbackCount: sumRes.fallbackCount,
    feedCounts: newsRes.feedCounts
  };
  saveCache(cache);
  console.log(`\nSaved verified live cache to ${CACHE_PATH} in ${((Date.now() - start) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error('\nPIPELINE TEST FAILED:', err);
  process.exit(1);
});
