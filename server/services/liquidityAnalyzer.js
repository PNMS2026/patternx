/**
 * LiquidityAnalyzer — Detects Smart Money Concepts (SMC) structures.
 *
 * Structures detected:
 * - Order Blocks (OB)
 * - Fair Value Gaps (FVG)
 * - Liquidity Sweeps
 * - Break of Structure (BOS)
 * - Change of Character (ChoCH)
 * - Premium / Discount zones
 */

function findSwingPoints(candles, lookback = 3) {
  const swingHighs = [];
  const swingLows = [];

  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;

    for (let j = 1; j <= lookback; j++) {
      if (candles[i].high <= candles[i - j].high || candles[i].high <= candles[i + j].high) isHigh = false;
      if (candles[i].low >= candles[i - j].low || candles[i].low >= candles[i + j].low) isLow = false;
    }

    if (isHigh) swingHighs.push({ index: i, price: candles[i].high, time: candles[i].time });
    if (isLow) swingLows.push({ index: i, price: candles[i].low, time: candles[i].time });
  }

  return { swingHighs, swingLows };
}

export class LiquidityAnalyzer {

  /**
   * Detect all liquidity structures.
   */
  static analyzeAll(candles) {
    if (!candles || candles.length < 10) return { orderBlocks: [], fvgs: [], sweeps: [], bos: [], choch: [], zones: null };

    const { swingHighs, swingLows } = findSwingPoints(candles, 3);

    return {
      orderBlocks: this.detectOrderBlocks(candles),
      fvgs: this.detectFairValueGaps(candles),
      sweeps: this.detectLiquiditySweeps(candles, swingHighs, swingLows),
      bos: this.detectBreakOfStructure(candles, swingHighs, swingLows),
      choch: this.detectChangeOfCharacter(candles, swingHighs, swingLows),
      zones: this.calculatePremiumDiscount(candles),
    };
  }

  /**
   * Order Blocks — Last opposing candle before a strong impulse move.
   * Bullish OB: Last bearish candle before a bullish impulse
   * Bearish OB: Last bullish candle before a bearish impulse
   */
  static detectOrderBlocks(candles) {
    const orderBlocks = [];
    const avgRange = candles.slice(-50).reduce((s, c) => s + (c.high - c.low), 0) / Math.min(50, candles.length);

    for (let i = 2; i < candles.length; i++) {
      const curr = candles[i];
      const prev = candles[i - 1];
      const prevPrev = candles[i - 2];

      // Bullish Order Block: bearish candle followed by strong bullish impulse
      if (prev.close < prev.open && curr.close > curr.open) {
        const impulseSize = curr.close - curr.open;
        if (impulseSize > avgRange * 1.5) {
          // Check if price broke above the previous candle's high
          if (curr.close > prev.high) {
            const isMitigated = this._isOBMitigated(candles, i, prev.low, prev.high, 'bullish');
            orderBlocks.push({
              type: 'orderBlock',
              direction: 'bullish',
              zone: { high: prev.open, low: prev.low },
              time: prev.time,
              index: i - 1,
              strength: Math.min(100, Math.round(impulseSize / avgRange * 30)),
              status: isMitigated ? 'mitigated' : 'fresh',
            });
          }
        }
      }

      // Bearish Order Block: bullish candle followed by strong bearish impulse
      if (prev.close > prev.open && curr.close < curr.open) {
        const impulseSize = curr.open - curr.close;
        if (impulseSize > avgRange * 1.5) {
          if (curr.close < prev.low) {
            const isMitigated = this._isOBMitigated(candles, i, prev.low, prev.high, 'bearish');
            orderBlocks.push({
              type: 'orderBlock',
              direction: 'bearish',
              zone: { high: prev.high, low: prev.close },
              time: prev.time,
              index: i - 1,
              strength: Math.min(100, Math.round(impulseSize / avgRange * 30)),
              status: isMitigated ? 'mitigated' : 'fresh',
            });
          }
        }
      }
    }

    // Keep only the last 30 order blocks
    return orderBlocks.slice(-30);
  }

  static _isOBMitigated(candles, obIndex, low, high, direction) {
    for (let i = obIndex + 1; i < candles.length; i++) {
      if (direction === 'bullish' && candles[i].low <= low) return true;
      if (direction === 'bearish' && candles[i].high >= high) return true;
    }
    return false;
  }

  /**
   * Fair Value Gaps — Three-candle imbalance zones.
   * Bullish FVG: candle[i-2].high < candle[i].low (gap up)
   * Bearish FVG: candle[i-2].low > candle[i].high (gap down)
   */
  static detectFairValueGaps(candles) {
    const fvgs = [];

    for (let i = 2; i < candles.length; i++) {
      const c0 = candles[i - 2]; // first candle
      const c1 = candles[i - 1]; // middle candle (impulse)
      const c2 = candles[i];     // third candle

      // Bullish FVG: gap between c0's high and c2's low
      if (c0.high < c2.low) {
        const gapHigh = c2.low;
        const gapLow = c0.high;
        const fillPct = this._calculateFVGFill(candles, i, gapLow, gapHigh, 'bullish');

        fvgs.push({
          type: 'fvg',
          direction: 'bullish',
          zone: { high: gapHigh, low: gapLow },
          time: c1.time,
          index: i - 1,
          fillPercentage: fillPct,
          status: fillPct >= 100 ? 'filled' : fillPct > 0 ? 'partially_filled' : 'unfilled',
        });
      }

      // Bearish FVG: gap between c2's high and c0's low
      if (c0.low > c2.high) {
        const gapHigh = c0.low;
        const gapLow = c2.high;
        const fillPct = this._calculateFVGFill(candles, i, gapLow, gapHigh, 'bearish');

        fvgs.push({
          type: 'fvg',
          direction: 'bearish',
          zone: { high: gapHigh, low: gapLow },
          time: c1.time,
          index: i - 1,
          fillPercentage: fillPct,
          status: fillPct >= 100 ? 'filled' : fillPct > 0 ? 'partially_filled' : 'unfilled',
        });
      }
    }

    // Keep only the last 30
    return fvgs.slice(-30);
  }

  static _calculateFVGFill(candles, fvgIndex, gapLow, gapHigh, direction) {
    const gapSize = gapHigh - gapLow;
    if (gapSize === 0) return 100;

    let maxPenetration = 0;
    for (let i = fvgIndex + 1; i < candles.length; i++) {
      if (direction === 'bullish') {
        // Price coming down into the gap
        if (candles[i].low < gapHigh) {
          const penetration = gapHigh - Math.max(candles[i].low, gapLow);
          maxPenetration = Math.max(maxPenetration, penetration);
        }
      } else {
        // Price coming up into the gap
        if (candles[i].high > gapLow) {
          const penetration = Math.min(candles[i].high, gapHigh) - gapLow;
          maxPenetration = Math.max(maxPenetration, penetration);
        }
      }
    }

    return Math.min(100, Math.round(maxPenetration / gapSize * 100));
  }

  /**
   * Liquidity Sweeps — Wicks beyond previous swing highs/lows.
   */
  static detectLiquiditySweeps(candles, swingHighs, swingLows) {
    const sweeps = [];

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];

      // Check if current candle wicks above a recent swing high then closes below it
      for (const sh of swingHighs) {
        if (sh.index >= i - 1) continue; // must be a past swing
        if (sh.index < i - 50) continue; // not too old

        if (c.high > sh.price && c.close < sh.price) {
          sweeps.push({
            type: 'liquiditySweep',
            direction: 'bearish', // swept buy-side liquidity
            level: sh.price,
            wickHigh: c.high,
            time: c.time,
            index: i,
            swingIndex: sh.index,
            strength: Math.min(100, Math.round((c.high - sh.price) / (c.high - c.low) * 100)),
          });
        }
      }

      // Check wicks below swing lows
      for (const sl of swingLows) {
        if (sl.index >= i - 1) continue;
        if (sl.index < i - 50) continue;

        if (c.low < sl.price && c.close > sl.price) {
          sweeps.push({
            type: 'liquiditySweep',
            direction: 'bullish', // swept sell-side liquidity
            level: sl.price,
            wickLow: c.low,
            time: c.time,
            index: i,
            swingIndex: sl.index,
            strength: Math.min(100, Math.round((sl.price - c.low) / (c.high - c.low) * 100)),
          });
        }
      }
    }

    return sweeps.slice(-20);
  }

  /**
   * Break of Structure (BOS) — Trend continuation signals.
   */
  static detectBreakOfStructure(candles, swingHighs, swingLows) {
    const bosSignals = [];

    // Bullish BOS: higher high
    for (let i = 1; i < swingHighs.length; i++) {
      if (swingHighs[i].price > swingHighs[i - 1].price) {
        bosSignals.push({
          type: 'bos',
          direction: 'bullish',
          level: swingHighs[i - 1].price,
          breakPrice: swingHighs[i].price,
          time: swingHighs[i].time,
          index: swingHighs[i].index,
        });
      }
    }

    // Bearish BOS: lower low
    for (let i = 1; i < swingLows.length; i++) {
      if (swingLows[i].price < swingLows[i - 1].price) {
        bosSignals.push({
          type: 'bos',
          direction: 'bearish',
          level: swingLows[i - 1].price,
          breakPrice: swingLows[i].price,
          time: swingLows[i].time,
          index: swingLows[i].index,
        });
      }
    }

    return bosSignals.slice(-20);
  }

  /**
   * Change of Character (ChoCH) — First break against the current trend.
   */
  static detectChangeOfCharacter(candles, swingHighs, swingLows) {
    const chochSignals = [];

    // Bearish ChoCH: after a series of higher highs, a lower low
    for (let i = 2; i < swingHighs.length; i++) {
      // Were we in an uptrend? (rising highs)
      if (swingHighs[i - 1].price > swingHighs[i - 2].price) {
        // Find the low after the last swing high
        const relevantLows = swingLows.filter(sl =>
          sl.index > swingHighs[i - 2].index && sl.index < swingHighs[i].index
        );

        if (relevantLows.length >= 2) {
          const lastLow = relevantLows[relevantLows.length - 1];
          const prevLow = relevantLows[relevantLows.length - 2];

          if (lastLow.price < prevLow.price) {
            chochSignals.push({
              type: 'choch',
              direction: 'bearish',
              level: prevLow.price,
              breakPrice: lastLow.price,
              time: lastLow.time,
              index: lastLow.index,
            });
          }
        }
      }
    }

    // Bullish ChoCH: after a series of lower lows, a higher high
    for (let i = 2; i < swingLows.length; i++) {
      if (swingLows[i - 1].price < swingLows[i - 2].price) {
        const relevantHighs = swingHighs.filter(sh =>
          sh.index > swingLows[i - 2].index && sh.index < swingLows[i].index
        );

        if (relevantHighs.length >= 2) {
          const lastHigh = relevantHighs[relevantHighs.length - 1];
          const prevHigh = relevantHighs[relevantHighs.length - 2];

          if (lastHigh.price > prevHigh.price) {
            chochSignals.push({
              type: 'choch',
              direction: 'bullish',
              level: prevHigh.price,
              breakPrice: lastHigh.price,
              time: lastHigh.time,
              index: lastHigh.index,
            });
          }
        }
      }
    }

    return chochSignals.slice(-10);
  }

  /**
   * Premium / Discount Zones — Based on the current range.
   */
  static calculatePremiumDiscount(candles) {
    // Use last 100 candles or less
    const recent = candles.slice(-100);
    const high = Math.max(...recent.map(c => c.high));
    const low = Math.min(...recent.map(c => c.low));
    const range = high - low;
    const mid = low + range * 0.5;
    const currentPrice = recent[recent.length - 1].close;

    return {
      high,
      low,
      equilibrium: mid,
      premiumZone: { high, low: mid },         // Above 50%
      discountZone: { high: mid, low },         // Below 50%
      currentPrice,
      zone: currentPrice > mid ? 'premium' : 'discount',
      percentile: Math.round((currentPrice - low) / range * 100),
    };
  }
}
