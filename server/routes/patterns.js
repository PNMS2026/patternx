import { Router } from 'express';
import { DataService } from '../services/dataService.js';
import { PatternRecognition } from '../services/patternRecognition.js';
import { LiquidityAnalyzer } from '../services/liquidityAnalyzer.js';
import { Backtester } from '../services/backtester.js';

const router = Router();

// In-memory cache for computed results (pattern detection is CPU-intensive)
const resultsCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function getCacheKey(symbol, timeframe) { return `${symbol}_${timeframe}`; }

/**
 * GET /api/patterns/:symbol/:timeframe
 * Get detected patterns with backtest results.
 */
router.get('/:symbol/:timeframe', async (req, res) => {
  try {
    const { symbol, timeframe } = req.params;
    const key = getCacheKey(symbol, timeframe);

    // Check cache
    const cached = resultsCache.get(key);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return res.json(cached.data);
    }

    // Fetch data
    const { data: candles } = await DataService.getData(symbol, timeframe);
    if (!candles || candles.length === 0) {
      return res.status(404).json({ error: 'No data available' });
    }

    // Detect patterns
    const patterns = PatternRecognition.detectAll(candles);

    // Backtest all patterns
    const { patternResults, aggregatedStats } = Backtester.backtest(patterns, candles);

    // Detect liquidity structures
    const liquidity = LiquidityAnalyzer.analyzeAll(candles);

    const result = {
      symbol,
      timeframe,
      totalCandles: candles.length,
      patterns: patterns.slice(0, 100), // limit to last 100
      backtestResults: patternResults.slice(0, 100),
      aggregatedStats,
      liquidity,
      timestamp: Date.now(),
    };

    // Cache
    resultsCache.set(key, { data: result, timestamp: Date.now() });

    res.json(result);
  } catch (e) {
    console.error('[Route] Pattern error:', e);
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/patterns/stats/all
 * Get aggregated statistics across all symbols and timeframes.
 */
router.get('/stats/all', async (req, res) => {
  try {
    const symbols = ['XAUUSD', 'BTCUSD'];
    const timeframes = ['1h', '4h', '1d'];
    const allStats = {};

    for (const symbol of symbols) {
      allStats[symbol] = {};
      for (const tf of timeframes) {
        const { data: candles } = await DataService.getData(symbol, tf);
        if (!candles || candles.length === 0) continue;

        const patterns = PatternRecognition.detectAll(candles);
        const { aggregatedStats } = Backtester.backtest(patterns, candles);
        allStats[symbol][tf] = aggregatedStats;
      }
    }

    res.json({ stats: allStats, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/patterns/filter
 * Filter patterns by criteria.
 * Query params: symbol, timeframe, minRate, direction, type
 */
router.get('/filter/search', async (req, res) => {
  try {
    const {
      symbol = 'XAUUSD',
      timeframe = '1h',
      minRate = 0,
      direction = 'all',
      type = 'all',
    } = req.query;

    const { data: candles } = await DataService.getData(symbol, timeframe);
    if (!candles || candles.length === 0) {
      return res.status(404).json({ error: 'No data available' });
    }

    const patterns = PatternRecognition.detectAll(candles);
    const { aggregatedStats } = Backtester.backtest(patterns, candles);

    const filtered = Backtester.filterStats(aggregatedStats, {
      minRate: parseFloat(minRate),
      direction,
      type,
    });

    res.json({
      symbol,
      timeframe,
      filters: { minRate, direction, type },
      stats: filtered,
      totalPatterns: aggregatedStats.length,
      filteredCount: filtered.length,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/patterns/liquidity/:symbol/:timeframe
 * Get only liquidity structures.
 */
router.get('/liquidity/:symbol/:timeframe', async (req, res) => {
  try {
    const { symbol, timeframe } = req.params;
    const { data: candles } = await DataService.getData(symbol, timeframe);

    if (!candles || candles.length === 0) {
      return res.status(404).json({ error: 'No data available' });
    }

    const liquidity = LiquidityAnalyzer.analyzeAll(candles);
    res.json({ symbol, timeframe, liquidity });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
