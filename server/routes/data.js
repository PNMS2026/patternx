import { Router } from 'express';
import { DataService } from '../services/dataService.js';

const router = Router();

/**
 * GET /api/data/:symbol/:timeframe
 * Get stored OHLCV data for a symbol and timeframe.
 * Data is served from memory (loaded on startup from permanent storage).
 */
router.get('/:symbol/:timeframe', async (req, res) => {
  try {
    const { symbol, timeframe } = req.params;

    const validSymbols = ['XAUUSD', 'BTCUSD'];
    const validTimeframes = ['5m', '15m', '1h', '4h', '1d'];

    if (!validSymbols.includes(symbol)) {
      return res.status(400).json({ error: `Invalid symbol. Use: ${validSymbols.join(', ')}` });
    }
    if (!validTimeframes.includes(timeframe)) {
      return res.status(400).json({ error: `Invalid timeframe. Use: ${validTimeframes.join(', ')}` });
    }

    const result = DataService.getData(symbol, timeframe);

    res.json({
      symbol,
      timeframe,
      source: result.source,
      count: result.count,
      data: result.data,
    });
  } catch (e) {
    console.error('[Route] Data error:', e);
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/data/refresh/:symbol
 * Force re-download 3 years of historical data from Yahoo Finance.
 * This wipes and replaces the saved data for all timeframes.
 */
router.post('/refresh/:symbol', async (req, res) => {
  try {
    const { symbol } = req.params;
    const timeframes = ['5m', '15m', '1h', '4h', '1d'];
    const results = {};

    for (const tf of timeframes) {
      const result = await DataService.redownload(symbol, tf);
      results[tf] = { source: result.source, count: result.count };
    }

    res.json({ symbol, refreshed: results });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/data/store/info
 * Get information about all stored data (counts, date ranges, sources).
 */
router.get('/store/info', (req, res) => {
  res.json(DataService.getStoreInfo());
});

export default router;
