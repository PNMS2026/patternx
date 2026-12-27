import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { MT5Client } from './mt5Client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Permanent data directory (historical data saved here forever)
const DATA_DIR = join(__dirname, '../../data');
// Temporary cache for quick lookups (short-lived)
const CACHE_DIR = join(__dirname, '../../cache');

// Ensure directories exist
for (const dir of [DATA_DIR, CACHE_DIR]) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

// Yahoo Finance symbol mapping
const YF_SYMBOL_MAP = {
  'XAUUSD': 'GC=F',
  'BTCUSD': 'BTC-USD',
};

// Yahoo Finance interval mapping
const YF_INTERVAL_MAP = {
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '1h',  // Yahoo doesn't support 4h; aggregate from 1h
  '1d': '1d',
};

// Range for initial 3-year download from Yahoo
const YF_HISTORICAL_RANGE = {
  '5m': '60d',     // Yahoo only allows 60 days for 5m
  '15m': '60d',    // Yahoo only allows 60 days for 15m
  '1h': '730d',    // ~2 years for 1h
  '4h': '730d',    // aggregated from 1h
  '1d': '10y',     // full history for daily
};

// Symbols and timeframes we track
const SYMBOLS = ['XAUUSD', 'BTCUSD'];
const TIMEFRAMES = ['5m', '15m', '1h', '4h', '1d'];

// In-memory data store: { "XAUUSD_1h": { candles: [...], lastSaved: ts } }
const memoryStore = {};

// Event listeners for data updates
const updateListeners = [];

/**
 * DataService — Two-tier data architecture:
 *
 *  1. HISTORICAL (permanent): 3 years of past data downloaded once from
 *     Yahoo Finance and saved to /data/ as JSON files. Never expires.
 *
 *  2. LIVE (MT5): When MT5 is connected, new closed candles are automatically
 *     appended to the stored data and persisted to disk.
 *
 * On startup the service loads saved data into memory. If no saved data exists,
 * it downloads 3 years from Yahoo Finance as the initial seed.
 */
export class DataService {

  // ───────────────────────────────────────────────
  // PUBLIC API
  // ───────────────────────────────────────────────

  /**
   * Initialize the data service — load or download historical data for
   * every symbol/timeframe pair, then subscribe to MT5 for live updates.
   */
  static async initialize() {
    console.log('\n📦 [DataService] Initializing data store...');

    for (const symbol of SYMBOLS) {
      for (const tf of TIMEFRAMES) {
        await this._loadOrDownload(symbol, tf);
      }
    }

    const counts = SYMBOLS.map(s =>
      `${s}: ${TIMEFRAMES.map(tf => `${tf}=${this.getCandleCount(s, tf)}`).join(', ')}`
    );
    console.log(`📦 [DataService] Data ready:`);
    counts.forEach(c => console.log(`   ${c}`));
    console.log('');

    // If MT5 is connected, subscribe to live candle updates for all pairs
    this._subscribeToMT5();
  }

  /**
   * Get stored candle data for a symbol and timeframe.
   * Returns from memory (fast) — no network call.
   */
  static getData(symbol, timeframe) {
    const key = this._key(symbol, timeframe);
    const store = memoryStore[key];

    if (store && store.candles.length > 0) {
      return {
        data: store.candles,
        source: store.source || 'stored',
        cached: true,
        count: store.candles.length,
      };
    }

    return { data: [], source: 'none', cached: false, count: 0 };
  }

  /**
   * Force re-download historical data from Yahoo Finance (wipes and replaces).
   */
  static async redownload(symbol, timeframe) {
    console.log(`🔄 [DataService] Re-downloading ${symbol} ${timeframe}...`);
    const data = await this._fetchFromYahoo(symbol, timeframe);
    if (data && data.length > 0) {
      let candles = data;
      if (timeframe === '4h') candles = this._aggregateCandles(data, 4);
      candles = this._dedupe(candles);
      this._setStore(symbol, timeframe, candles, 'yahoo');
      this._saveToDisk(symbol, timeframe);
      console.log(`✅ [DataService] Re-downloaded ${candles.length} candles for ${symbol} ${timeframe}`);
    }
    return this.getData(symbol, timeframe);
  }

  /**
   * Append a single closed candle from MT5 to stored data.
   * Called automatically when MT5 bridge reports a new candle close.
   */
  static appendCandle(symbol, timeframe, candle) {
    const key = this._key(symbol, timeframe);
    const store = memoryStore[key];
    if (!store) return;

    // Check if this candle already exists (by timestamp)
    const lastCandle = store.candles[store.candles.length - 1];
    if (lastCandle && lastCandle.time === candle.time) {
      // Update the last candle (it was still forming, now it's closed)
      store.candles[store.candles.length - 1] = candle;
    } else if (!lastCandle || candle.time > lastCandle.time) {
      // New candle — append
      store.candles.push(candle);
      console.log(`📊 [DataService] New candle appended: ${symbol} ${timeframe} @ ${new Date(candle.time * 1000).toISOString()} C=${candle.close}`);
    } else {
      // Old candle, ignore
      return;
    }

    // Persist to disk (debounced — save at most every 5 seconds)
    this._debouncedSave(symbol, timeframe);

    // Notify listeners
    this._notifyListeners(symbol, timeframe, candle);
  }

  /**
   * Update the current (in-progress) candle without appending.
   * Used for live tick updates from MT5.
   */
  static updateCurrentCandle(symbol, timeframe, candle) {
    const key = this._key(symbol, timeframe);
    const store = memoryStore[key];
    if (!store || store.candles.length === 0) return;

    const lastCandle = store.candles[store.candles.length - 1];
    if (lastCandle.time === candle.time) {
      // Update OHLCV of the forming candle
      store.candles[store.candles.length - 1] = candle;
    } else if (candle.time > lastCandle.time) {
      // This is a brand-new candle starting — previous candle just closed
      // The previous candle is already final, append this new one
      store.candles.push(candle);
    }
  }

  /**
   * Register a listener for data updates (new candle appended).
   * callback(symbol, timeframe, candle)
   */
  static onUpdate(callback) {
    updateListeners.push(callback);
  }

  /**
   * Get candle count for a symbol/timeframe.
   */
  static getCandleCount(symbol, timeframe) {
    const key = this._key(symbol, timeframe);
    return memoryStore[key]?.candles?.length || 0;
  }

  /**
   * Get info about all stored data.
   */
  static getStoreInfo() {
    const info = {};
    for (const symbol of SYMBOLS) {
      info[symbol] = {};
      for (const tf of TIMEFRAMES) {
        const key = this._key(symbol, tf);
        const store = memoryStore[key];
        if (store) {
          const first = store.candles[0];
          const last = store.candles[store.candles.length - 1];
          info[symbol][tf] = {
            count: store.candles.length,
            source: store.source,
            from: first ? new Date(first.time * 1000).toISOString().split('T')[0] : null,
            to: last ? new Date(last.time * 1000).toISOString().split('T')[0] : null,
            lastSaved: store.lastSaved ? new Date(store.lastSaved).toISOString() : null,
          };
        }
      }
    }
    return info;
  }

  // ───────────────────────────────────────────────
  // PRIVATE: Storage
  // ───────────────────────────────────────────────

  static _key(symbol, timeframe) { return `${symbol}_${timeframe}`; }

  /**
   * Load data from disk, or download from Yahoo if no saved data exists.
   */
  static async _loadOrDownload(symbol, timeframe) {
    const key = this._key(symbol, timeframe);
    const filePath = join(DATA_DIR, `${key}.json`);

    // Try loading from disk first
    if (existsSync(filePath)) {
      try {
        const saved = JSON.parse(readFileSync(filePath, 'utf8'));
        if (saved.candles && saved.candles.length > 0) {
          memoryStore[key] = {
            candles: saved.candles,
            source: saved.source || 'stored',
            lastSaved: saved.savedAt || Date.now(),
          };
          console.log(`   ✅ ${key}: Loaded ${saved.candles.length} candles from disk (${saved.from || '?'} → ${saved.to || '?'})`);
          return;
        }
      } catch (e) {
        console.warn(`   ⚠️ ${key}: Failed to read saved data: ${e.message}`);
      }
    }

    // No saved data — download from Yahoo Finance
    console.log(`   ⬇️  ${key}: No saved data found, downloading from Yahoo Finance...`);
    const data = await this._fetchFromYahoo(symbol, timeframe);

    if (data && data.length > 0) {
      let candles = data;
      if (timeframe === '4h') candles = this._aggregateCandles(data, 4);
      candles = this._dedupe(candles);
      this._setStore(symbol, timeframe, candles, 'yahoo');
      this._saveToDisk(symbol, timeframe);
      console.log(`   ✅ ${key}: Downloaded and saved ${candles.length} candles`);
    } else {
      memoryStore[key] = { candles: [], source: 'none', lastSaved: 0 };
      console.log(`   ❌ ${key}: Failed to download data`);
    }
  }

  /**
   * Set the in-memory store for a symbol/timeframe.
   */
  static _setStore(symbol, timeframe, candles, source) {
    const key = this._key(symbol, timeframe);
    memoryStore[key] = {
      candles,
      source,
      lastSaved: Date.now(),
    };
  }

  /**
   * Persist in-memory data to disk.
   */
  static _saveToDisk(symbol, timeframe) {
    const key = this._key(symbol, timeframe);
    const store = memoryStore[key];
    if (!store || store.candles.length === 0) return;

    const filePath = join(DATA_DIR, `${key}.json`);
    const first = store.candles[0];
    const last = store.candles[store.candles.length - 1];

    try {
      writeFileSync(filePath, JSON.stringify({
        symbol,
        timeframe,
        source: store.source,
        count: store.candles.length,
        from: new Date(first.time * 1000).toISOString(),
        to: new Date(last.time * 1000).toISOString(),
        savedAt: Date.now(),
        candles: store.candles,
      }));
      store.lastSaved = Date.now();
    } catch (e) {
      console.error(`[DataService] Save error for ${key}:`, e.message);
    }
  }

  /** Debounce disk writes to avoid excessive I/O on live candle updates. */
  static _saveTimers = {};
  static _debouncedSave(symbol, timeframe) {
    const key = this._key(symbol, timeframe);
    if (this._saveTimers[key]) clearTimeout(this._saveTimers[key]);
    this._saveTimers[key] = setTimeout(() => {
      this._saveToDisk(symbol, timeframe);
    }, 5000);
  }

  // ───────────────────────────────────────────────
  // PRIVATE: Yahoo Finance (initial 3-year download)
  // ───────────────────────────────────────────────

  static async _fetchFromYahoo(symbol, timeframe) {
    const yfSymbol = YF_SYMBOL_MAP[symbol] || symbol;
    const interval = YF_INTERVAL_MAP[timeframe] || '1d';
    const range = YF_HISTORICAL_RANGE[timeframe] || '3y';

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfSymbol)}?interval=${interval}&range=${range}&includePrePost=false`;

    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);

      const json = await response.json();
      const result = json.chart?.result?.[0];
      if (!result?.timestamp) throw new Error('No data in Yahoo Finance response');

      const timestamps = result.timestamp;
      const quotes = result.indicators?.quote?.[0];
      if (!quotes) throw new Error('No quote data in response');

      const candles = [];
      for (let i = 0; i < timestamps.length; i++) {
        const o = quotes.open?.[i];
        const h = quotes.high?.[i];
        const l = quotes.low?.[i];
        const c = quotes.close?.[i];
        const v = quotes.volume?.[i];
        if (o == null || h == null || l == null || c == null) continue;

        candles.push({
          time: timestamps[i],
          open: parseFloat(o.toFixed(5)),
          high: parseFloat(h.toFixed(5)),
          low: parseFloat(l.toFixed(5)),
          close: parseFloat(c.toFixed(5)),
          volume: v || 0,
        });
      }

      console.log(`   [Yahoo] ${yfSymbol} ${interval}: ${candles.length} candles (range: ${range})`);
      return candles;
    } catch (e) {
      console.error(`   [Yahoo] Error fetching ${symbol} ${timeframe}: ${e.message}`);
      return null;
    }
  }

  // ───────────────────────────────────────────────
  // PRIVATE: MT5 Live Subscription
  // ───────────────────────────────────────────────

  /**
   * Subscribe to MT5 candle updates for all tracked symbol/timeframe pairs.
   * When MT5 reports a new closed candle, append it to stored data.
   */
  static _subscribeToMT5() {
    const mt5 = MT5Client.instance;
    if (!mt5) return;

    // Called when MT5 first connects (or reconnects)
    const setupSubscriptions = () => {
      if (!mt5.isConnected) return;

      console.log('📡 [DataService] Subscribing to MT5 live feeds...');

      for (const symbol of SYMBOLS) {
        for (const tf of TIMEFRAMES) {
          mt5.subscribe(symbol, tf, (candle, isNewCandle) => {
            if (isNewCandle) {
              // A candle just CLOSED — append the previous completed candle
              // The new candle is the one now forming.
              // We want to save the *closed* candle, which is the data we just received
              // as the final state before the new candle opened.
              this.appendCandle(symbol, tf, candle);
            } else {
              // Still forming — update in-memory for live chart display
              this.updateCurrentCandle(symbol, tf, candle);
            }
          });
        }
      }
    };

    // Subscribe now if connected
    if (mt5.isConnected) {
      setupSubscriptions();
    }

    // Also subscribe when MT5 reconnects
    mt5.onReconnect = setupSubscriptions;
  }

  static _notifyListeners(symbol, timeframe, candle) {
    for (const cb of updateListeners) {
      try { cb(symbol, timeframe, candle); } catch (e) {}
    }
  }

  // ───────────────────────────────────────────────
  // PRIVATE: Utilities
  // ───────────────────────────────────────────────

  /** Remove duplicate candles and sort ascending by time. */
  static _dedupe(candles) {
    candles.sort((a, b) => a.time - b.time);
    const seen = new Set();
    return candles.filter(c => {
      if (seen.has(c.time)) return false;
      seen.add(c.time);
      return true;
    });
  }

  /** Aggregate hourly candles into N-hour candles (e.g., 4H from 1H). */
  static _aggregateCandles(candles, hours) {
    const result = [];
    const msPerGroup = hours * 3600;

    for (let i = 0; i < candles.length;) {
      const groupStart = candles[i].time;
      const groupEnd = groupStart + msPerGroup;

      let open = candles[i].open;
      let high = candles[i].high;
      let low = candles[i].low;
      let close = candles[i].close;
      let volume = candles[i].volume;

      i++;
      while (i < candles.length && candles[i].time < groupEnd) {
        high = Math.max(high, candles[i].high);
        low = Math.min(low, candles[i].low);
        close = candles[i].close;
        volume += candles[i].volume;
        i++;
      }

      result.push({ time: groupStart, open, high, low, close, volume });
    }

    return result;
  }
}
