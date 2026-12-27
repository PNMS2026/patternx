import { Router } from 'express';
import { DataService } from '../services/dataService.js';
import { PatternRecognition } from '../services/patternRecognition.js';
import { LiquidityAnalyzer } from '../services/liquidityAnalyzer.js';
import { AIService } from '../services/aiService.js';

const router = Router();

/**
 * POST /api/ai/analyze
 * Full AI analysis of current market state.
 * Body: { symbol, timeframe }
 */
router.post('/analyze', async (req, res) => {
  try {
    const { symbol = 'XAUUSD', timeframe = '1h' } = req.body;

    const { data: candles } = await DataService.getData(symbol, timeframe);
    if (!candles || candles.length === 0) {
      return res.status(404).json({ error: 'No data available for analysis' });
    }

    const patterns = PatternRecognition.detectAll(candles);
    const liquidity = LiquidityAnalyzer.analyzeAll(candles);
    const analysis = await AIService.analyzeMarket(symbol, timeframe, candles, patterns, liquidity);

    res.json({
      symbol,
      timeframe,
      analysis,
      patternsCount: patterns.length,
      timestamp: Date.now(),
    });
  } catch (e) {
    console.error('[Route] AI analyze error:', e);
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/ai/pattern-insight
 * AI analysis of a specific pattern.
 * Body: { symbol, timeframe, patternIndex }
 */
router.post('/pattern-insight', async (req, res) => {
  try {
    const { symbol = 'XAUUSD', timeframe = '1h', patternIndex = 0 } = req.body;

    const { data: candles } = await DataService.getData(symbol, timeframe);
    const patterns = PatternRecognition.detectAll(candles);
    const liquidity = LiquidityAnalyzer.analyzeAll(candles);

    if (patternIndex >= patterns.length) {
      return res.status(404).json({ error: 'Pattern not found at that index' });
    }

    const insight = await AIService.analyzePattern(patterns[patternIndex], candles, liquidity);
    res.json({ pattern: patterns[patternIndex], insight, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/ai/confluence/:symbol/:timeframe
 * AI-powered confluence detection.
 */
router.get('/confluence/:symbol/:timeframe', async (req, res) => {
  try {
    const { symbol, timeframe } = req.params;

    const { data: candles } = await DataService.getData(symbol, timeframe);
    const patterns = PatternRecognition.detectAll(candles);
    const liquidity = LiquidityAnalyzer.analyzeAll(candles);
    const confluences = await AIService.detectConfluences(symbol, timeframe, patterns, liquidity);

    res.json({ symbol, timeframe, ...confluences, timestamp: Date.now() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
