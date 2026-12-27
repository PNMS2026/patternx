<div align="center">

# 📈 PatternX

### XAUUSD & BTC AI Pattern Recognition & Liquidity Analysis Terminal

[![Vite 5](https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![WebSocket](https://img.shields.io/badge/WebSocket-Live%20Feed-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
[![Lightweight Charts](https://img.shields.io/badge/TradingView-Lightweight%20Charts-2962FF?style=for-the-badge&logo=tradingview&logoColor=white)](https://www.tradingview.com/lightweight-charts/)
[![Python MT5](https://img.shields.io/badge/MT5%20Bridge-Python%20Optional-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.metatrader5.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](./LICENSE)

[![GitHub Stars](https://img.shields.io/github/stars/PNMS2026/patternx?style=flat-square)](https://github.com/PNMS2026/patternx/stargazers)
[![GitHub Issues](https://img.shields.io/github/issues/PNMS2026/patternx?style=flat-square)](https://github.com/PNMS2026/patternx/issues)
[![Last Commit](https://img.shields.io/github/last-commit/PNMS2026/patternx?style=flat-square)](https://github.com/PNMS2026/patternx/commits/main)

**25 Chart & Candlestick Patterns • 5 SMC Liquidity Detectors • Built-In Backtester • Bundled OHLC Data • Optional MT5 & AI Panel**

[Features](#-features) • [Architecture](#-architecture) • [Detected Patterns](#-detected-patterns--smc-concepts) • [Quick Start](#-quick-start) • [API Reference](#-api-reference) • [MT5 Bridge](#-optional-metatrader-5-bridge)

</div>

---

> [!WARNING]
> **Educational & Research Disclaimer:** PatternX is strictly for **educational, analytical, and software-research purposes only** — it is **not financial advice**. Trading gold (`XAUUSD`), forex, CFDs, or crypto (`BTCUSD`) carries substantial risk of loss. Always validate strategies rigorously and use **paper/demo accounts** only.

---

## ✨ Features

- **Interactive Candlestick Terminal:** Powered by TradingView `lightweight-charts` with responsive panels for patterns, liquidity zones, stats, and AI commentary.
- **25 Classical Patterns:** Automated recognition across both candlestick formations and multi-bar chart structures.
- **5 Smart Money Concepts (SMC) Detectors:** Order Blocks, Fair Value Gaps (FVGs), Liquidity Sweeps, Break of Structure (BOS), and Change of Character (CHoCH).
- **Works Offline Out of the Box:** Ships with bundled sample OHLC JSON datasets for **`BTCUSD`** and **`XAUUSD`** across 5 timeframes (`5m`, `15m`, `1h`, `4h`, `1d`), plus Yahoo Finance refresh support.
- **Backtester & Confluence Engine:** Evaluates historical pattern performance and synthesizes multi-signal confluence.
- **Optional AI Analysis Panel:** Integrates **Google Gemini** (`gemini-2.5-flash` default) or **NVIDIA NIM** (`llama-3.3-70b-instruct` default) via `.env`.
- **Optional MetaTrader 5 Bridge:** Live market feed bridge in Python (`mt5bridge/bridge.py`) over WebSockets.

---

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Sources["Market Data Sources"]
        JSON["Bundled OHLC JSON (BTCUSD / XAUUSD)"]
        YF["Yahoo Finance API"]
        MT5["Optional MT5 Python Bridge (:8765)"]
    end

    subgraph Backend["Express + WebSocket Server (:3001)"]
        DS["dataService.js"]
        PR["patternRecognition.js (25 patterns)"]
        LA["liquidityAnalyzer.js (5 SMC modules)"]
        BT["backtester.js"]
        AI["aiService.js (Gemini / NVIDIA NIM)"]
    end

    subgraph Frontend["Vite Chart Terminal (:5173)"]
        CH["Lightweight Charts"]
        PT["Pattern Table & Stats Panel"]
        LP["Liquidity Panel"]
        AP["AI Insight Panel"]
    end

    JSON --> DS
    YF --> DS
    MT5 --> DS
    DS --> PR
    DS --> LA
    PR --> BT
    PR --> AI
    LA --> AI
    Backend <-->|REST /api + WS /ws| Frontend
```

---

## 📊 Detected Patterns & SMC Concepts

### Candlestick Patterns (15)

| Bullish / Reversal | Bearish / Reversal | Indecision / Multi-Bar |
| :--- | :--- | :--- |
| Hammer | Shooting Star | Doji |
| Inverted Hammer | Hanging Man | Morning Star |
| Bullish Engulfing | Bearish Engulfing | Evening Star |
| Bullish Harami | Bearish Harami | Three White Soldiers |
| Tweezer Bottom | Tweezer Top | Three Black Crows |

*(15 candlestick patterns + 10 chart structure patterns = **25 total** named detectors in `server/services/patternRecognition.js`.)*

### Chart Structure Patterns (10)

| Continuation / Wedge | Reversal | Triangles |
| :--- | :--- | :--- |
| Cup & Handle | Head & Shoulders | Ascending Triangle |
| Falling Wedge | Inverse Head & Shoulders | Descending Triangle |
| Rising Wedge | Double Top / Double Bottom | Symmetrical Triangle |

### Smart Money / Liquidity Analysis (`liquidityAnalyzer.js`)

| Module | Method | What It Detects |
| :--- | :--- | :--- |
| **Order Blocks (OB)** | `detectOrderBlocks()` | Institutional supply/demand origin candles |
| **Fair Value Gaps (FVG)** | `detectFairValueGaps()` | Price imbalance gaps across 3-bar sequences |
| **Liquidity Sweeps** | `detectLiquiditySweeps()` | Stop-hunts past swing highs/lows |
| **Break of Structure (BOS)** | `detectBreakOfStructure()` | Trend-continuation swing breaks |
| **Change of Character (CHoCH)** | `detectChangeOfCharacter()` | Early structural reversal shifts |

---

## 🚀 Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/PNMS2026/patternx.git
cd patternx
npm install
```

### 2. Configure Environment (Optional for AI Panel)

```bash
cp .env.example .env
```

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `3001` | Express + WebSocket backend port |
| `DATA_CACHE_DIR` | `./cache` | Local OHLC cache directory (gitignored) |
| `GEMINI_API_KEY` | — | Optional Google Gemini key for AI commentary |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model override |
| `NVIDIA_NIM_API_KEY` | — | Optional NVIDIA NIM key for AI commentary |
| `NVIDIA_NIM_MODEL` | `llama-3.3-70b-instruct` | NVIDIA NIM model override |
| `MT5_BRIDGE_HOST` | `localhost` | Optional MT5 Python bridge host |
| `MT5_BRIDGE_PORT` | `8765` | Optional MT5 Python bridge port |

### 3. Run Frontend + Backend Together

```bash
npm run dev:all
```

- **Backend API & WebSocket:** `http://localhost:3001`
- **Vite Frontend Terminal:** `http://localhost:5173`

Or run in separate terminals:

```bash
npm run server   # Express + WS backend (:3001)
npm run dev      # Vite frontend (:5173)
npm run build    # Production bundle -> dist/
```

---

## 🔌 API Reference

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/api/health` | Server status, MT5 connection flag, data store metadata |
| `GET` | `/api/data/store/info` | Available symbols, timeframes & cache metadata |
| `GET` | `/api/data/:symbol/:timeframe` | Fetch OHLC candles (e.g., `BTCUSD`, `XAUUSD` • `5m`, `15m`, `1h`, `4h`, `1d`) |
| `POST` | `/api/data/refresh/:symbol` | Refresh market data for a symbol |
| `GET` | `/api/patterns/:symbol/:timeframe` | Detected patterns + backtest context for a chart |
| `GET` | `/api/patterns/stats/all` | Aggregated pattern statistics across datasets |
| `GET` | `/api/patterns/filter/search` | Filtered pattern search across symbols/timeframes |
| `GET` | `/api/patterns/liquidity/:symbol/:timeframe` | Full SMC report (`orderBlocks`, `fvgs`, `sweeps`, `bos`, `choch`) |
| `POST` | `/api/ai/analyze` | AI technical analysis over supplied chart context |
| `POST` | `/api/ai/pattern-insight` | AI commentary for a specific detected pattern |
| `GET` | `/api/ai/confluence/:symbol/:timeframe` | AI-assisted multi-signal confluence summary |

---

## 🔗 Optional MetaTrader 5 Bridge

Requires **Windows** with a running **MetaTrader 5** terminal:

```bash
pip install -r mt5bridge/requirements.txt
npm run mt5bridge
```

Dependencies: `MetaTrader5>=5.0.45`, `websockets>=12.0`.

---

## 📁 Project Structure

<details>
<summary><b>Click to expand full repository tree</b></summary>

```text
patternx/
├── data/                     # Bundled OHLC sample JSON (BTCUSD & XAUUSD: 5m, 15m, 1h, 4h, 1d)
├── mt5bridge/                # Optional Python MetaTrader 5 WebSocket bridge
│   ├── bridge.py
│   └── requirements.txt
├── server/
│   ├── routes/               # ai.js, data.js, patterns.js
│   ├── services/             # aiService, backtester, dataService, liquidityAnalyzer, mt5Client, patternRecognition
│   └── index.js              # Express + WebSocket entrypoint
├── src/
│   ├── components/           # chart, aiPanel, liquidityPanel, patternTable, statsPanel
│   ├── styles/index.css
│   ├── utils/api.js
│   └── main.js
├── .env.example
├── .gitignore
├── index.html
├── LICENSE
├── package.json
└── vite.config.js
```

</details>

---

## 🗺 Roadmap

- [ ] Add recorded terminal screenshot / GIF preview
- [ ] Add configurable backtest risk/reward & slippage settings
- [ ] Deploy read-only online demo powered by bundled JSON datasets
- [ ] Expand unit tests for pattern & liquidity detectors

---

## 🤝 Contributing

Contributions and feedback are welcome via [Issues](https://github.com/PNMS2026/patternx/issues) and Pull Requests.

## 📄 License

Released under the [MIT License](./LICENSE).

---

<div align="center">

Built by **[PNMS2026](https://github.com/PNMS2026)** • Explore more: [Seed Brain Lab](https://github.com/PNMS2026/seed-brain-lab) • [AI Arena](https://github.com/PNMS2026/ai-arena) • [CosmoGen AI](https://github.com/PNMS2026/cosmogen-ai) • [Sentinel AI Auditor](https://github.com/PNMS2026/sentinel-ai-auditor)

</div>
