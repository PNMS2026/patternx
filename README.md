# PatternX

**XAUUSD & BTC AI Pattern Recognition & Liquidity Analysis Terminal**

PatternX is a full-stack chart analysis web app combining TradingView Lightweight Charts, real-time WebSocket updates, classical/liquidity pattern detection, backtesting, and optional AI commentary via Google Gemini or NVIDIA NIM — with an optional Python bridge for MetaTrader 5.

> **Disclaimer:** Educational and research purposes only — **not financial advice**. Always validate strategies thoroughly and use paper/demo trading only. Trading CFDs, forex, gold, and crypto carries substantial risk of loss.

---

## Features

- **Interactive Candlestick Terminal:** Built with `lightweight-charts` (`src/components/chart.js`).
- **Pattern & Liquidity Analytics:** Dedicated backend detectors (`patternRecognition.js`, `liquidityAnalyzer.js`) and backtester (`backtester.js`).
- **Live Data + Bundled Sample Data:** Yahoo Finance integration plus bundled JSON OHLC snapshots (`data/BTCUSD_*.json`, `data/XAUUSD_*.json`) for quick offline testing.
- **Optional MetaTrader 5 Bridge:** Python bridge in `mt5bridge/bridge.py` (`MetaTrader5` + `websockets`).
- **Optional AI Panel:** Connect Gemini or NVIDIA NIM via `.env` for automated setup explanations.

---

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Add optional GEMINI_API_KEY / NVIDIA_NIM_API_KEY for the AI analysis panel
```

### 3. Run Frontend + Backend Together

```bash
npm run dev:all
# Backend API & WebSocket: http://localhost:3001
# Vite UI:                 http://localhost:5173
```

Or run separately:

```bash
npm run server   # Express + WebSocket API (port 3001)
npm run dev      # Vite frontend (port 5173)
```

### 4. Build Production Bundle

```bash
npm run build
```

### 5. Optional MT5 Bridge (Windows + MetaTrader 5 Terminal)

```bash
pip install -r mt5bridge/requirements.txt
npm run mt5bridge
```

---

## Project Structure

```text
patternx/
├── data/                 # Sample OHLC JSON datasets (BTCUSD & XAUUSD)
├── mt5bridge/            # Optional Python MetaTrader 5 WebSocket bridge
├── server/
│   ├── routes/           # /api/data, /api/patterns, /api/ai
│   └── services/         # AI, backtester, data, liquidity, MT5 client, patterns
├── src/
│   ├── components/       # Chart, AI panel, liquidity panel, pattern table, stats
│   └── utils/            # Frontend API helpers
├── .env.example
└── vite.config.js
```

---

## Publishing Ideas

- **Code:** GitHub (include a screenshot/GIF of the candlestick chart + detected patterns)
- **Live Demo:** Deploy frontend + read-only backend using the bundled sample JSON datasets
- **Community:** `r/algotrading`, `r/Forex`, `r/quant`

---

## License

MIT License — see [LICENSE](./LICENSE).
