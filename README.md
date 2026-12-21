# SignalDeck

An **Editorial Broadsheet × Hardware Instrument** desktop mission control and floating widgets for live **Artificial Analysis** benchmarks and hourly **Antigravity-summarized tech news**, built with Electron, React, Vite, and Tailwind CSS.

## Design

- **Warm Newsprint Broadsheet (`PAPER`, default):** Fraunces display serif, Space Grotesk sans, JetBrains Mono telemetry, hairline architectural rules, and International Orange (`#FF4D1C`) signal stamps — paired with a recessed matte-carbon Braun / Teenage Engineering-inspired hardware instrument deck for benchmarks.
- **Carbon Night Ops (`CARBON`):** Switchable matte-carbon dark edition from the masthead or Control Deck.

## Features

- **Artificial Analysis // Top 10 Hardware Deck (replaces SWE-bench):**
  - **MATRIX:** Live Top 10 ranked by **Intelligence Index v5.1**, **Output Speed (tok/s)**, **Lowest Cost ($/1M blended)**, **Latency (TTFT)**, or **Value Score**, with **`1 / FAMILY` vs `ALL VARIANTS`** toggle, lab filters, Top-3 hero telemetry podium, segmented analog bars, and expandable sub-benchmark drawers (`FrontierCode 2.0`, `Terminal-Bench 4.1`, `HLE Diamond`, `FrontierPhysics`, `AutomationBench`, `Omniscience`, `Cost/Task`, `Time/Task`).
  - **RADAR:** Interactive 5-axis SVG pentagon compare chart (up to 4 models) across Intelligence, Speed, Cost Efficiency, Responsiveness, and Code/Omni with winner callouts.
  - **FRONTIER MAP:** Interactive 3-variable Pareto bubble chart (X-axis toggle: Cost $/1M log or Output Speed tok/s; Y-axis: Intelligence Index; bubble size: context window) with an International Orange Pareto frontier wire and click-to-lock reticle.
- **Three Always-On-Top Floating Desktop Widgets:**
  - **AA // Top 6–10 Pulse** (`?widget=benchmarks`): Matte-carbon hardware card with `IQ INDEX` / `TOK/S` / `LOW $/1M` switches.
  - **Antigravity Brief Index Card** (`?widget=news`): Theme-aware cycling index card with signal stamp, *"Why it matters"* takeaway, and prev/next/pause controls.
  - **Markets Ticker Card** (`?widget=markets`): Live `BTC`, `ETH`, `SOL`, `XRP` + Tech 10 with sparklines and 1-click ping refresh (toggle via `MKTS` in masthead).
- **Market Telemetry // Stocks & Crypto:** Recessed crypto wells (`BTC`, `ETH`, `SOL`, `XRP`) and a 2-column equities quotation table (`NVDA`, `AAPL`, `MSFT`, `GOOGL`, `AMZN`, `META`, `AMD`, `TSLA`, `AVGO`, `TSM`, `ALV.DE`) with inline SVG sparklines, EUR/USD currency formatting, `1D/24H` vs `5D/7D` switch, and fast `PING` refresh.
- **Antigravity Intelligence Broadsheet:** Hourly executive brief + zero-click news feed with `SIGNAL 8+` filter, category & search filters, bookmarks, dismiss, and local `agy.exe` batched summarization (5-article chunks, `shell: false`, cached ID reuse).
- **LMArena Cross-Check & Release Ledger:** Compact human-preference Elo leaderboard with snapshot deltas + recent Epoch AI & OpenRouter model drops.

## Live Data Sources

- **Artificial Analysis:** `https://artificialanalysis.ai/leaderboards/models` (live RSC JSON payload — no API key required)
- **Crypto (BTC, ETH, SOL, XRP):** CoinGecko Markets API (Binance 24hr ticker fallback)
- **Equities (11 Stocks):** Yahoo Finance v8 Chart API (`NVDA`, `AAPL`, `MSFT`, `GOOGL`, `AMZN`, `META`, `AMD`, `TSLA`, `AVGO`, `TSM`, `ALV.DE`)
- **LMArena CSV:** `https://raw.githubusercontent.com/arielshakaramiro/llm-leaderboard-tracker/main/data/text.csv`
- **OpenRouter Models API:** `https://openrouter.ai/api/v1/models`
- **Epoch AI Notable Models CSV:** `https://epoch.ai/data/notable_ai_models.csv`
- **News Feeds:** Hacker News Front Page (Algolia API), TechCrunch AI, The Verge AI, Ars Technica Tech Lab, and Simon Willison

## Setup & Usage

```powershell
npm install
npm run build
npm start
```

- **Windowless launch:** Double-click `launch.vbs` (or the Desktop shortcut created by `create-shortcut.ps1`).
- **Verify live pipeline:** `node scripts/test-pipeline.js` (add `--fresh-news` to re-scrape all feeds).
- **Smoke test Electron:** `.\node_modules\electron\dist\electron.exe . --smoke-test`
