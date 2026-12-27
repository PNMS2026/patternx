/**
 * Backtester — Tests each detected pattern against historical data
 * to compute success rates, average returns, and risk/reward ratios.
 */

export class Backtester {

  /**
   * Backtest all patterns against the candle data.
   * @param {Array} patterns - Detected patterns from PatternRecognition
   * @param {Array} candles - OHLCV data
   * @param {Object} options - { maxHoldBars, riskRewardTarget }
   * @returns {Object} { patternResults, aggregatedStats }
   */
  static backtest(patterns, candles, options = {}) {
    const {
      maxHoldBars = 20,      // max candles to hold before timeout
      riskRewardTarget = 2,  // R:R target for TP
    } = options;

    const results = [];

    for (const pattern of patterns) {
      const result = this._backtestSingle(pattern, candles, maxHoldBars, riskRewardTarget);
      if (result) {
        results.push(result);
      }
    }

    // Aggregate statistics by pattern name
    const aggregated = this._aggregateStats(results);

    return { patternResults: results, aggregatedStats: aggregated };
  }

  /**
   * Backtest a single pattern instance.
   */
  static _backtestSingle(pattern, candles, maxHoldBars, rrTarget) {
    const entryIndex = pattern.endIndex + 1;
    if (entryIndex >= candles.length - 1) return null; // can't backtest, no future data

    const entryCandle = candles[entryIndex];
    const entry = entryCandle.open; // enter at open of next candle

    let stopLoss, takeProfit;

    if (pattern.stopLoss && pattern.takeProfit) {
      stopLoss = pattern.stopLoss;
      // Recalculate TP based on R:R target
      const risk = Math.abs(entry - pattern.stopLoss);
      if (pattern.direction === 'bullish') {
        takeProfit = entry + risk * rrTarget;
      } else {
        takeProfit = entry - risk * rrTarget;
      }
    } else {
      // Fallback: use pattern key levels
      const range = Math.abs(entry - (pattern.keyLevels?.[0] || entry)) || entry * 0.01;
      if (pattern.direction === 'bullish') {
        stopLoss = entry - range;
        takeProfit = entry + range * rrTarget;
      } else {
        stopLoss = entry + range;
        takeProfit = entry - range * rrTarget;
      }
    }

    // Simulate the trade
    let outcome = 'timeout';
    let exitPrice = null;
    let exitIndex = null;
    let maxFavorable = 0;
    let maxAdverse = 0;

    const endIdx = Math.min(entryIndex + maxHoldBars, candles.length - 1);

    for (let i = entryIndex + 1; i <= endIdx; i++) {
      const c = candles[i];

      if (pattern.direction === 'bullish') {
        // Check stop loss
        if (c.low <= stopLoss) {
          outcome = 'loss';
          exitPrice = stopLoss;
          exitIndex = i;
          break;
        }
        // Check take profit
        if (c.high >= takeProfit) {
          outcome = 'win';
          exitPrice = takeProfit;
          exitIndex = i;
          break;
        }
        maxFavorable = Math.max(maxFavorable, c.high - entry);
        maxAdverse = Math.max(maxAdverse, entry - c.low);
      } else {
        // Bearish
        if (c.high >= stopLoss) {
          outcome = 'loss';
          exitPrice = stopLoss;
          exitIndex = i;
          break;
        }
        if (c.low <= takeProfit) {
          outcome = 'win';
          exitPrice = takeProfit;
          exitIndex = i;
          break;
        }
        maxFavorable = Math.max(maxFavorable, entry - c.low);
        maxAdverse = Math.max(maxAdverse, c.high - entry);
      }
    }

    // If timeout, exit at close of last bar
    if (outcome === 'timeout') {
      exitPrice = candles[endIdx].close;
      exitIndex = endIdx;
    }

    const returnPct = pattern.direction === 'bullish'
      ? ((exitPrice - entry) / entry) * 100
      : ((entry - exitPrice) / entry) * 100;

    const risk = Math.abs(entry - stopLoss);
    const actualRR = risk > 0 ? Math.abs(exitPrice - entry) / risk : 0;

    return {
      patternName: pattern.name,
      patternType: pattern.type,
      direction: pattern.direction,
      confidence: pattern.confidence,
      entryTime: entryCandle.time,
      entryPrice: entry,
      stopLoss,
      takeProfit,
      exitPrice,
      exitIndex,
      outcome,
      returnPct: Math.round(returnPct * 100) / 100,
      riskReward: Math.round(actualRR * 100) / 100,
      holdingBars: exitIndex - entryIndex,
      maxFavorableExcursion: Math.round(maxFavorable * 100) / 100,
      maxAdverseExcursion: Math.round(maxAdverse * 100) / 100,
    };
  }

  /**
   * Aggregate results by pattern name.
   */
  static _aggregateStats(results) {
    const groups = {};

    for (const r of results) {
      if (!groups[r.patternName]) {
        groups[r.patternName] = {
          patternName: r.patternName,
          patternType: r.patternType,
          direction: r.direction,
          wins: 0,
          losses: 0,
          timeouts: 0,
          totalOccurrences: 0,
          totalReturn: 0,
          totalRR: 0,
          returns: [],
        };
      }

      const g = groups[r.patternName];
      g.totalOccurrences++;
      g.totalReturn += r.returnPct;
      g.totalRR += r.riskReward;
      g.returns.push(r.returnPct);

      if (r.outcome === 'win') g.wins++;
      else if (r.outcome === 'loss') g.losses++;
      else g.timeouts++;
    }

    // Calculate final stats
    const stats = Object.values(groups).map(g => {
      const decided = g.wins + g.losses;
      const successRate = decided > 0 ? (g.wins / decided) * 100 : 0;
      const avgReturn = g.totalOccurrences > 0 ? g.totalReturn / g.totalOccurrences : 0;
      const avgRR = g.totalOccurrences > 0 ? g.totalRR / g.totalOccurrences : 0;

      // Profit factor
      const grossProfit = g.returns.filter(r => r > 0).reduce((s, r) => s + r, 0);
      const grossLoss = Math.abs(g.returns.filter(r => r < 0).reduce((s, r) => s + r, 0));
      const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

      // Expectancy
      const avgWin = g.wins > 0 ? g.returns.filter(r => r > 0).reduce((s, r) => s + r, 0) / g.wins : 0;
      const avgLoss = g.losses > 0 ? Math.abs(g.returns.filter(r => r < 0).reduce((s, r) => s + r, 0) / g.losses) : 0;
      const winRate = decided > 0 ? g.wins / decided : 0;
      const expectancy = (winRate * avgWin) - ((1 - winRate) * avgLoss);

      return {
        patternName: g.patternName,
        patternType: g.patternType,
        direction: g.direction,
        totalOccurrences: g.totalOccurrences,
        wins: g.wins,
        losses: g.losses,
        timeouts: g.timeouts,
        successRate: Math.round(successRate * 10) / 10,
        avgReturn: Math.round(avgReturn * 100) / 100,
        avgRiskReward: Math.round(avgRR * 100) / 100,
        profitFactor: Math.round(profitFactor * 100) / 100,
        expectancy: Math.round(expectancy * 100) / 100,
        avgWin: Math.round(avgWin * 100) / 100,
        avgLoss: Math.round(avgLoss * 100) / 100,
      };
    });

    // Sort by success rate descending
    stats.sort((a, b) => b.successRate - a.successRate);

    return stats;
  }

  /**
   * Get stats filtered by criteria.
   */
  static filterStats(stats, { minRate = 0, direction = 'all', type = 'all' } = {}) {
    return stats.filter(s => {
      if (s.successRate < minRate) return false;
      if (direction !== 'all' && s.direction !== direction) return false;
      if (type !== 'all' && s.patternType !== type) return false;
      return true;
    });
  }
}
