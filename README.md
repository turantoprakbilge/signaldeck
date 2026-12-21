# SignalDeck

Desktop mission control and floating widgets for live **AI benchmarks** and hourly **Antigravity-summarized tech news**, built with Electron, React, Vite, and Tailwind CSS.

## Features

- **Editorial Mission Control Dashboard:** Frameless dark glass window with live signal ticker, SVG hourly refresh countdown ring, system tray menu, and persisted settings/cache (atomic JSON, no native C++ addons).
- **Two Always-On-Top Floating Desktop Widgets:**
  - **Benchmark Pulse** (`?widget=benchmarks`): Top 5 LMArena Elo & SWE-bench Verified models.
  - **News Brief Flash** (`?widget=news`): Cycles through summarized headlines and one-line *"Why it matters"* takeaways with prev/next/pause controls.
- **Toggleable In-App Bento Widgets:**
  - **Antigravity Hourly Briefing** — 3-bullet executive digest + benchmark watch takeaway.
  - **LMArena Frontier Leaderboard** — Live Elo rankings, snapshot deltas, lab filters, and search.
  - **SWE-bench Coding Arena** — Verified, Lite, Multimodal, Test, and Multilingual leaderboards.
  - **Intelligence vs. Cost Pareto Scatter** — Interactive SVG plotting LMArena Elo against live OpenRouter pricing.
  - **Zero-Click Tech & AI News Feed** — Signal score (`1–10`), category & source badges, *"Why it matters"*, concise summary bullets, bookmarks, dismiss, and filters.
  - **Recent Model Drops** — Latest notable releases from Epoch AI / OpenRouter.
- **Hourly Auto-Refresh Pipeline:** Configurable interval (`30m` / `1h` / `2h` / `6h`). Uses your local Antigravity CLI (`agy`) in safe 5-article batches (`shell: false`), caches already-summarized articles to skip redundant work, and falls back gracefully if any batch fails.

## Live Data Sources

- **LMArena CSV:** `https://raw.githubusercontent.com/arielshakaramiro/llm-leaderboard-tracker/main/data/text.csv`
- **SWE-bench JSON:** `https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json`
- **OpenRouter Models API:** `https://openrouter.ai/api/v1/models`
- **Epoch AI Notable Models CSV:** `https://epoch.ai/data/notable_ai_models.csv`
- **News Feeds:** Hacker News Front Page (Algolia API), TechCrunch AI, The Verge AI, Ars Technica Tech Lab, and Simon Willison

## Prerequisites

- **Node.js** (18+ recommended) and **npm**
- **Antigravity CLI (`agy`)** installed and signed in locally (used for hourly news summarization; resolves via `%LOCALAPPDATA%` WinGet package path or `where.exe agy`).

## Setup & Usage

```powershell
npm install
npm run build
npm start
```

### Windows Launchers

- **Windowless launch:** Double-click `launch.vbs`.
- **Desktop shortcut:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\create-shortcut.ps1
  ```
- **End-to-end backend test (fetches live feeds & runs `agy`):**
  ```powershell
  node scripts/test-pipeline.js
  ```

### Note on Windows ARM64

If npm skips lifecycle scripts or `extract-zip` exits early while installing Electron on Windows ARM64 (e.g. Node 26 / npm 11), extract the downloaded `electron-v*-win32-arm64.zip` into `node_modules\electron\dist` and set `node_modules\electron\path.txt` to `electron.exe`.
