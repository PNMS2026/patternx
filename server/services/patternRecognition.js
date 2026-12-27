/**
 * PatternRecognition — Detects candlestick and chart patterns from OHLCV data.
 *
 * Each detector returns an array of pattern instances:
 * {
 *   name: string,           // e.g. "Bullish Engulfing"
 *   type: string,           // "candlestick" | "chart"
 *   direction: string,      // "bullish" | "bearish"
 *   startIndex: number,     // first candle index of the pattern
 *   endIndex: number,       // last candle index of the pattern
 *   confidence: number,     // 0-100
 *   keyLevels: number[],    // important price levels
 *   entryPrice: number,     // suggested entry
 *   stopLoss: number,       // suggested SL
 *   takeProfit: number,     // suggested TP
 * }
 */

// ─────────────────────────────────────────────
// UTILITY FUNCTIONS
// ─────────────────────────────────────────────

function bodySize(c) { return Math.abs(c.close - c.open); }
function upperWick(c) { return c.high - Math.max(c.open, c.close); }
function lowerWick(c) { return Math.min(c.open, c.close) - c.low; }
function totalRange(c) { return c.high - c.low; }
function isBullish(c) { return c.close > c.open; }
function isBearish(c) { return c.close < c.open; }
function bodyMid(c) { return (c.open + c.close) / 2; }
function avgBody(candles) {
  return candles.reduce((s, c) => s + bodySize(c), 0) / candles.length;
}

// ─────────────────────────────────────────────
// CANDLESTICK PATTERNS (Single / Two / Three candle)
// ─────────────────────────────────────────────

function detectDoji(candles, i) {
  const c = candles[i];
  const range = totalRange(c);
  if (range === 0) return null;
  const bodyRatio = bodySize(c) / range;
  if (bodyRatio > 0.1) return null;

  // Check context for direction
  const prev = candles.slice(Math.max(0, i - 5), i);
  const trend = prev.length >= 3 ? (prev[prev.length - 1].close - prev[0].close) : 0;

  return {
    name: 'Doji',
    type: 'candlestick',
    direction: trend > 0 ? 'bearish' : 'bullish', // reversal signal
    startIndex: i,
    endIndex: i,
    confidence: Math.round((1 - bodyRatio) * 60 + 20),
    keyLevels: [c.high, c.low],
    entryPrice: c.close,
    stopLoss: trend > 0 ? c.high : c.low,
    takeProfit: trend > 0 ? c.low - (c.high - c.low) : c.high + (c.high - c.low),
  };
}

function detectHammer(candles, i) {
  const c = candles[i];
  const range = totalRange(c);
  if (range === 0) return null;

  const body = bodySize(c);
  const lower = lowerWick(c);
  const upper = upperWick(c);

  // Hammer: small body at top, long lower wick (>= 2x body), small upper wick
  if (lower >= body * 2 && upper <= body * 0.5 && body / range > 0.1) {
    // Need prior downtrend
    const prev = candles.slice(Math.max(0, i - 5), i);
    if (prev.length >= 3 && prev[prev.length - 1].close < prev[0].close) {
      return {
        name: 'Hammer',
        type: 'candlestick',
        direction: 'bullish',
        startIndex: i,
        endIndex: i,
        confidence: Math.min(85, Math.round(lower / body * 15 + 40)),
        keyLevels: [c.low, c.high],
        entryPrice: c.close,
        stopLoss: c.low,
        takeProfit: c.close + (c.close - c.low) * 1.5,
      };
    }
  }
  return null;
}

function detectInvertedHammer(candles, i) {
  const c = candles[i];
  const range = totalRange(c);
  if (range === 0) return null;

  const body = bodySize(c);
  const lower = lowerWick(c);
  const upper = upperWick(c);

  if (upper >= body * 2 && lower <= body * 0.5 && body / range > 0.1) {
    const prev = candles.slice(Math.max(0, i - 5), i);
    if (prev.length >= 3 && prev[prev.length - 1].close < prev[0].close) {
      return {
        name: 'Inverted Hammer',
        type: 'candlestick',
        direction: 'bullish',
        startIndex: i,
        endIndex: i,
        confidence: Math.min(80, Math.round(upper / body * 12 + 35)),
        keyLevels: [c.low, c.high],
        entryPrice: c.close,
        stopLoss: c.low,
        takeProfit: c.close + (c.high - c.close) * 1.5,
      };
    }
  }
  return null;
}

function detectShootingStar(candles, i) {
  const c = candles[i];
  const range = totalRange(c);
  if (range === 0) return null;

  const body = bodySize(c);
  const upper = upperWick(c);
  const lower = lowerWick(c);

  if (upper >= body * 2 && lower <= body * 0.5 && body / range > 0.1) {
    const prev = candles.slice(Math.max(0, i - 5), i);
    if (prev.length >= 3 && prev[prev.length - 1].close > prev[0].close) {
      return {
        name: 'Shooting Star',
        type: 'candlestick',
        direction: 'bearish',
        startIndex: i,
        endIndex: i,
        confidence: Math.min(80, Math.round(upper / body * 12 + 35)),
        keyLevels: [c.high, c.low],
        entryPrice: c.close,
        stopLoss: c.high,
        takeProfit: c.close - (c.high - c.close) * 1.5,
      };
    }
  }
  return null;
}

function detectHangingMan(candles, i) {
  const c = candles[i];
  const range = totalRange(c);
  if (range === 0) return null;

  const body = bodySize(c);
  const lower = lowerWick(c);
  const upper = upperWick(c);

  if (lower >= body * 2 && upper <= body * 0.5 && body / range > 0.1) {
    const prev = candles.slice(Math.max(0, i - 5), i);
    if (prev.length >= 3 && prev[prev.length - 1].close > prev[0].close) {
      return {
        name: 'Hanging Man',
        type: 'candlestick',
        direction: 'bearish',
        startIndex: i,
        endIndex: i,
        confidence: Math.min(75, Math.round(lower / body * 12 + 30)),
        keyLevels: [c.high, c.low],
        entryPrice: c.close,
        stopLoss: c.high,
        takeProfit: c.close - (c.close - c.low) * 1.5,
      };
    }
  }
  return null;
}

function detectBullishEngulfing(candles, i) {
  if (i < 1) return null;
  const prev = candles[i - 1];
  const curr = candles[i];

  if (!isBearish(prev) || !isBullish(curr)) return null;
  if (curr.open > prev.close || curr.close < prev.open) return null;
  if (bodySize(curr) <= bodySize(prev)) return null;

  // Check for prior downtrend
  const context = candles.slice(Math.max(0, i - 6), i - 1);
  if (context.length >= 3 && context[context.length - 1].close >= context[0].close) return null;

  return {
    name: 'Bullish Engulfing',
    type: 'candlestick',
    direction: 'bullish',
    startIndex: i - 1,
    endIndex: i,
    confidence: Math.min(85, Math.round(bodySize(curr) / bodySize(prev) * 20 + 45)),
    keyLevels: [prev.low, curr.high],
    entryPrice: curr.close,
    stopLoss: Math.min(prev.low, curr.low),
    takeProfit: curr.close + (curr.close - Math.min(prev.low, curr.low)) * 2,
  };
}

function detectBearishEngulfing(candles, i) {
  if (i < 1) return null;
  const prev = candles[i - 1];
  const curr = candles[i];

  if (!isBullish(prev) || !isBearish(curr)) return null;
  if (curr.open < prev.close || curr.close > prev.open) return null;
  if (bodySize(curr) <= bodySize(prev)) return null;

  const context = candles.slice(Math.max(0, i - 6), i - 1);
  if (context.length >= 3 && context[context.length - 1].close <= context[0].close) return null;

  return {
    name: 'Bearish Engulfing',
    type: 'candlestick',
    direction: 'bearish',
    startIndex: i - 1,
    endIndex: i,
    confidence: Math.min(85, Math.round(bodySize(curr) / bodySize(prev) * 20 + 45)),
    keyLevels: [prev.high, curr.low],
    entryPrice: curr.close,
    stopLoss: Math.max(prev.high, curr.high),
    takeProfit: curr.close - (Math.max(prev.high, curr.high) - curr.close) * 2,
  };
}

function detectTweezerTop(candles, i) {
  if (i < 1) return null;
  const prev = candles[i - 1];
  const curr = candles[i];
  const tolerance = totalRange(prev) * 0.05;

  if (!isBullish(prev) || !isBearish(curr)) return null;
  if (Math.abs(prev.high - curr.high) > tolerance) return null;

  const context = candles.slice(Math.max(0, i - 6), i - 1);
  if (context.length >= 3 && context[context.length - 1].close <= context[0].close) return null;

  return {
    name: 'Tweezer Top',
    type: 'candlestick',
    direction: 'bearish',
    startIndex: i - 1,
    endIndex: i,
    confidence: 60,
    keyLevels: [prev.high, curr.low],
    entryPrice: curr.close,
    stopLoss: Math.max(prev.high, curr.high) * 1.001,
    takeProfit: curr.close - (Math.max(prev.high, curr.high) - curr.close) * 1.5,
  };
}

function detectTweezerBottom(candles, i) {
  if (i < 1) return null;
  const prev = candles[i - 1];
  const curr = candles[i];
  const tolerance = totalRange(prev) * 0.05;

  if (!isBearish(prev) || !isBullish(curr)) return null;
  if (Math.abs(prev.low - curr.low) > tolerance) return null;

  const context = candles.slice(Math.max(0, i - 6), i - 1);
  if (context.length >= 3 && context[context.length - 1].close >= context[0].close) return null;

  return {
    name: 'Tweezer Bottom',
    type: 'candlestick',
    direction: 'bullish',
    startIndex: i - 1,
    endIndex: i,
    confidence: 60,
    keyLevels: [prev.low, curr.high],
    entryPrice: curr.close,
    stopLoss: Math.min(prev.low, curr.low) * 0.999,
    takeProfit: curr.close + (curr.close - Math.min(prev.low, curr.low)) * 1.5,
  };
}

function detectMorningStar(candles, i) {
  if (i < 2) return null;
  const first = candles[i - 2];
  const second = candles[i - 1];
  const third = candles[i];

  if (!isBearish(first)) return null;
  if (bodySize(second) >= bodySize(first) * 0.5) return null; // small body
  if (!isBullish(third)) return null;
  if (third.close < bodyMid(first)) return null; // must close above midpoint of first

  const context = candles.slice(Math.max(0, i - 7), i - 2);
  if (context.length >= 3 && context[context.length - 1].close >= context[0].close) return null;

  return {
    name: 'Morning Star',
    type: 'candlestick',
    direction: 'bullish',
    startIndex: i - 2,
    endIndex: i,
    confidence: 80,
    keyLevels: [second.low, first.open],
    entryPrice: third.close,
    stopLoss: Math.min(first.low, second.low, third.low),
    takeProfit: third.close + (third.close - Math.min(first.low, second.low)) * 1.5,
  };
}

function detectEveningStar(candles, i) {
  if (i < 2) return null;
  const first = candles[i - 2];
  const second = candles[i - 1];
  const third = candles[i];

  if (!isBullish(first)) return null;
  if (bodySize(second) >= bodySize(first) * 0.5) return null;
  if (!isBearish(third)) return null;
  if (third.close > bodyMid(first)) return null;

  const context = candles.slice(Math.max(0, i - 7), i - 2);
  if (context.length >= 3 && context[context.length - 1].close <= context[0].close) return null;

  return {
    name: 'Evening Star',
    type: 'candlestick',
    direction: 'bearish',
    startIndex: i - 2,
    endIndex: i,
    confidence: 80,
    keyLevels: [second.high, first.open],
    entryPrice: third.close,
    stopLoss: Math.max(first.high, second.high, third.high),
    takeProfit: third.close - (Math.max(first.high, second.high) - third.close) * 1.5,
  };
}

function detectThreeWhiteSoldiers(candles, i) {
  if (i < 2) return null;
  const c1 = candles[i - 2], c2 = candles[i - 1], c3 = candles[i];

  if (!isBullish(c1) || !isBullish(c2) || !isBullish(c3)) return null;
  if (c2.close <= c1.close || c3.close <= c2.close) return null;
  if (c2.open < c1.open || c3.open < c2.open) return null; // opening higher
  // Each should have small upper wicks
  const avgRange = (totalRange(c1) + totalRange(c2) + totalRange(c3)) / 3;
  if (upperWick(c1) > avgRange * 0.3 || upperWick(c2) > avgRange * 0.3 || upperWick(c3) > avgRange * 0.3) return null;

  return {
    name: 'Three White Soldiers',
    type: 'candlestick',
    direction: 'bullish',
    startIndex: i - 2,
    endIndex: i,
    confidence: 82,
    keyLevels: [c1.low, c3.high],
    entryPrice: c3.close,
    stopLoss: c1.low,
    takeProfit: c3.close + (c3.close - c1.low) * 0.8,
  };
}

function detectThreeBlackCrows(candles, i) {
  if (i < 2) return null;
  const c1 = candles[i - 2], c2 = candles[i - 1], c3 = candles[i];

  if (!isBearish(c1) || !isBearish(c2) || !isBearish(c3)) return null;
  if (c2.close >= c1.close || c3.close >= c2.close) return null;
  if (c2.open > c1.open || c3.open > c2.open) return null;
  const avgRange = (totalRange(c1) + totalRange(c2) + totalRange(c3)) / 3;
  if (lowerWick(c1) > avgRange * 0.3 || lowerWick(c2) > avgRange * 0.3 || lowerWick(c3) > avgRange * 0.3) return null;

  return {
    name: 'Three Black Crows',
    type: 'candlestick',
    direction: 'bearish',
    startIndex: i - 2,
    endIndex: i,
    confidence: 82,
    keyLevels: [c1.high, c3.low],
    entryPrice: c3.close,
    stopLoss: c1.high,
    takeProfit: c3.close - (c1.high - c3.close) * 0.8,
  };
}

function detectBullishHarami(candles, i) {
  if (i < 1) return null;
  const prev = candles[i - 1];
  const curr = candles[i];

  if (!isBearish(prev) || !isBullish(curr)) return null;
  if (curr.open < prev.close || curr.close > prev.open) return null;
  if (bodySize(curr) >= bodySize(prev) * 0.6) return null;

  return {
    name: 'Bullish Harami',
    type: 'candlestick',
    direction: 'bullish',
    startIndex: i - 1,
    endIndex: i,
    confidence: 58,
    keyLevels: [prev.low, prev.open],
    entryPrice: curr.close,
    stopLoss: prev.low,
    takeProfit: curr.close + (curr.close - prev.low) * 1.2,
  };
}

function detectBearishHarami(candles, i) {
  if (i < 1) return null;
  const prev = candles[i - 1];
  const curr = candles[i];

  if (!isBullish(prev) || !isBearish(curr)) return null;
  if (curr.open > prev.close || curr.close < prev.open) return null;
  if (bodySize(curr) >= bodySize(prev) * 0.6) return null;

  return {
    name: 'Bearish Harami',
    type: 'candlestick',
    direction: 'bearish',
    startIndex: i - 1,
    endIndex: i,
    confidence: 58,
    keyLevels: [prev.high, prev.open],
    entryPrice: curr.close,
    stopLoss: prev.high,
    takeProfit: curr.close - (prev.high - curr.close) * 1.2,
  };
}

// ─────────────────────────────────────────────
// CHART PATTERNS (Multi-candle structural)
// ─────────────────────────────────────────────

function findSwingPoints(candles, lookback = 5) {
  const swingHighs = [];
  const swingLows = [];

  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;

    for (let j = 1; j <= lookback; j++) {
      if (candles[i].high <= candles[i - j].high || candles[i].high <= candles[i + j].high) isHigh = false;
      if (candles[i].low >= candles[i - j].low || candles[i].low >= candles[i + j].low) isLow = false;
    }

    if (isHigh) swingHighs.push({ index: i, price: candles[i].high });
    if (isLow) swingLows.push({ index: i, price: candles[i].low });
  }

  return { swingHighs, swingLows };
}

function detectDoubleTop(candles, swingHighs) {
  const patterns = [];
  const tolerance = 0.003; // 0.3% tolerance

  for (let i = 1; i < swingHighs.length; i++) {
    const first = swingHighs[i - 1];
    const second = swingHighs[i];
    const gap = second.index - first.index;

    if (gap < 10 || gap > 100) continue;
    if (Math.abs(first.price - second.price) / first.price > tolerance) continue;

    // Find the trough between the two peaks
    let troughPrice = Infinity;
    for (let j = first.index; j <= second.index; j++) {
      troughPrice = Math.min(troughPrice, candles[j].low);
    }

    const neckline = troughPrice;
    const height = ((first.price + second.price) / 2) - neckline;

    patterns.push({
      name: 'Double Top',
      type: 'chart',
      direction: 'bearish',
      startIndex: first.index,
      endIndex: second.index,
      confidence: 72,
      keyLevels: [first.price, second.price, neckline],
      entryPrice: neckline,
      stopLoss: Math.max(first.price, second.price),
      takeProfit: neckline - height,
    });
  }
  return patterns;
}

function detectDoubleBottom(candles, swingLows) {
  const patterns = [];
  const tolerance = 0.003;

  for (let i = 1; i < swingLows.length; i++) {
    const first = swingLows[i - 1];
    const second = swingLows[i];
    const gap = second.index - first.index;

    if (gap < 10 || gap > 100) continue;
    if (Math.abs(first.price - second.price) / first.price > tolerance) continue;

    let peakPrice = -Infinity;
    for (let j = first.index; j <= second.index; j++) {
      peakPrice = Math.max(peakPrice, candles[j].high);
    }

    const neckline = peakPrice;
    const height = neckline - ((first.price + second.price) / 2);

    patterns.push({
      name: 'Double Bottom',
      type: 'chart',
      direction: 'bullish',
      startIndex: first.index,
      endIndex: second.index,
      confidence: 72,
      keyLevels: [first.price, second.price, neckline],
      entryPrice: neckline,
      stopLoss: Math.min(first.price, second.price),
      takeProfit: neckline + height,
    });
  }
  return patterns;
}

function detectHeadAndShoulders(candles, swingHighs, swingLows) {
  const patterns = [];

  for (let i = 2; i < swingHighs.length; i++) {
    const leftShoulder = swingHighs[i - 2];
    const head = swingHighs[i - 1];
    const rightShoulder = swingHighs[i];

    // Head must be higher than both shoulders
    if (head.price <= leftShoulder.price || head.price <= rightShoulder.price) continue;

    // Shoulders should be roughly equal height (within 5%)
    const shoulderDiff = Math.abs(leftShoulder.price - rightShoulder.price) / leftShoulder.price;
    if (shoulderDiff > 0.05) continue;

    // Check spacing is reasonable
    const gap1 = head.index - leftShoulder.index;
    const gap2 = rightShoulder.index - head.index;
    if (gap1 < 5 || gap2 < 5 || gap1 > 80 || gap2 > 80) continue;
    if (Math.abs(gap1 - gap2) / Math.max(gap1, gap2) > 0.6) continue; // roughly symmetric

    // Find neckline (troughs between shoulders and head)
    let trough1 = Infinity, trough2 = Infinity;
    for (let j = leftShoulder.index; j <= head.index; j++) {
      trough1 = Math.min(trough1, candles[j].low);
    }
    for (let j = head.index; j <= rightShoulder.index; j++) {
      trough2 = Math.min(trough2, candles[j].low);
    }
    const neckline = (trough1 + trough2) / 2;
    const height = head.price - neckline;

    patterns.push({
      name: 'Head & Shoulders',
      type: 'chart',
      direction: 'bearish',
      startIndex: leftShoulder.index,
      endIndex: rightShoulder.index,
      confidence: 78,
      keyLevels: [leftShoulder.price, head.price, rightShoulder.price, neckline],
      entryPrice: neckline,
      stopLoss: rightShoulder.price,
      takeProfit: neckline - height,
    });
  }
  return patterns;
}

function detectInverseHeadAndShoulders(candles, swingHighs, swingLows) {
  const patterns = [];

  for (let i = 2; i < swingLows.length; i++) {
    const leftShoulder = swingLows[i - 2];
    const head = swingLows[i - 1];
    const rightShoulder = swingLows[i];

    if (head.price >= leftShoulder.price || head.price >= rightShoulder.price) continue;

    const shoulderDiff = Math.abs(leftShoulder.price - rightShoulder.price) / leftShoulder.price;
    if (shoulderDiff > 0.05) continue;

    const gap1 = head.index - leftShoulder.index;
    const gap2 = rightShoulder.index - head.index;
    if (gap1 < 5 || gap2 < 5 || gap1 > 80 || gap2 > 80) continue;
    if (Math.abs(gap1 - gap2) / Math.max(gap1, gap2) > 0.6) continue;

    let peak1 = -Infinity, peak2 = -Infinity;
    for (let j = leftShoulder.index; j <= head.index; j++) {
      peak1 = Math.max(peak1, candles[j].high);
    }
    for (let j = head.index; j <= rightShoulder.index; j++) {
      peak2 = Math.max(peak2, candles[j].high);
    }
    const neckline = (peak1 + peak2) / 2;
    const height = neckline - head.price;

    patterns.push({
      name: 'Inverse Head & Shoulders',
      type: 'chart',
      direction: 'bullish',
      startIndex: leftShoulder.index,
      endIndex: rightShoulder.index,
      confidence: 78,
      keyLevels: [leftShoulder.price, head.price, rightShoulder.price, neckline],
      entryPrice: neckline,
      stopLoss: rightShoulder.price,
      takeProfit: neckline + height,
    });
  }
  return patterns;
}

function detectTriangles(candles, swingHighs, swingLows) {
  const patterns = [];
  const minPoints = 4; // Need at least 2 highs and 2 lows

  // Sliding window to find triangles
  for (let start = 0; start < candles.length - 20; start += 10) {
    const end = Math.min(start + 60, candles.length);

    const highs = swingHighs.filter(s => s.index >= start && s.index < end);
    const lows = swingLows.filter(s => s.index >= start && s.index < end);

    if (highs.length < 2 || lows.length < 2) continue;

    // Calculate trendlines (simple linear regression)
    const highSlope = (highs[highs.length - 1].price - highs[0].price) / (highs[highs.length - 1].index - highs[0].index);
    const lowSlope = (lows[lows.length - 1].price - lows[0].price) / (lows[lows.length - 1].index - lows[0].index);

    const tolerance = 0.0001;

    // Ascending Triangle: flat top, rising lows
    if (Math.abs(highSlope) < tolerance && lowSlope > tolerance * 2) {
      patterns.push({
        name: 'Ascending Triangle',
        type: 'chart',
        direction: 'bullish',
        startIndex: Math.min(highs[0].index, lows[0].index),
        endIndex: Math.max(highs[highs.length - 1].index, lows[lows.length - 1].index),
        confidence: 70,
        keyLevels: [highs[0].price, lows[lows.length - 1].price],
        entryPrice: highs[0].price,
        stopLoss: lows[lows.length - 1].price,
        takeProfit: highs[0].price + (highs[0].price - lows[0].price),
      });
    }
    // Descending Triangle: flat bottom, falling highs
    else if (Math.abs(lowSlope) < tolerance && highSlope < -tolerance * 2) {
      patterns.push({
        name: 'Descending Triangle',
        type: 'chart',
        direction: 'bearish',
        startIndex: Math.min(highs[0].index, lows[0].index),
        endIndex: Math.max(highs[highs.length - 1].index, lows[lows.length - 1].index),
        confidence: 70,
        keyLevels: [highs[highs.length - 1].price, lows[0].price],
        entryPrice: lows[0].price,
        stopLoss: highs[highs.length - 1].price,
        takeProfit: lows[0].price - (highs[0].price - lows[0].price),
      });
    }
    // Symmetrical Triangle: converging lines
    else if (highSlope < -tolerance && lowSlope > tolerance) {
      const midPrice = (highs[0].price + lows[0].price) / 2;
      const lastClose = candles[Math.min(end - 1, candles.length - 1)].close;

      patterns.push({
        name: 'Symmetrical Triangle',
        type: 'chart',
        direction: lastClose > midPrice ? 'bullish' : 'bearish',
        startIndex: Math.min(highs[0].index, lows[0].index),
        endIndex: Math.max(highs[highs.length - 1].index, lows[lows.length - 1].index),
        confidence: 62,
        keyLevels: [highs[0].price, lows[0].price],
        entryPrice: lastClose,
        stopLoss: lastClose > midPrice ? lows[lows.length - 1].price : highs[highs.length - 1].price,
        takeProfit: lastClose > midPrice
          ? lastClose + (highs[0].price - lows[0].price) * 0.6
          : lastClose - (highs[0].price - lows[0].price) * 0.6,
      });
    }
  }
  return patterns;
}

function detectFlags(candles) {
  const patterns = [];

  for (let i = 15; i < candles.length - 5; i++) {
    // Look for a strong impulsive move (pole)
    const poleStart = i - 10;
    const poleEnd = i - 5;
    const poleMove = candles[poleEnd].close - candles[poleStart].close;
    const poleRange = Math.abs(poleMove);

    // Check average range for context
    const contextAvg = avgBody(candles.slice(Math.max(0, poleStart - 10), poleStart));
    if (poleRange < contextAvg * 3) continue; // pole must be strong

    // Check for flag (small channel in opposite direction)
    const flagCandles = candles.slice(poleEnd, Math.min(i + 5, candles.length));
    if (flagCandles.length < 3) continue;

    const flagMove = flagCandles[flagCandles.length - 1].close - flagCandles[0].close;
    const flagRange = Math.abs(flagMove);

    // Flag should retrace less than 50% of the pole and move in opposite direction
    if (flagRange > poleRange * 0.5) continue;
    if (Math.sign(flagMove) === Math.sign(poleMove)) continue;

    const direction = poleMove > 0 ? 'bullish' : 'bearish';
    const endIdx = Math.min(i + 4, candles.length - 1);

    patterns.push({
      name: direction === 'bullish' ? 'Bull Flag' : 'Bear Flag',
      type: 'chart',
      direction,
      startIndex: poleStart,
      endIndex: endIdx,
      confidence: 68,
      keyLevels: [candles[poleStart].close, candles[poleEnd].close, candles[endIdx].close],
      entryPrice: candles[endIdx].close,
      stopLoss: direction === 'bullish'
        ? Math.min(...flagCandles.map(c => c.low))
        : Math.max(...flagCandles.map(c => c.high)),
      takeProfit: direction === 'bullish'
        ? candles[endIdx].close + poleRange
        : candles[endIdx].close - poleRange,
    });
  }
  return patterns;
}

function detectWedges(candles, swingHighs, swingLows) {
  const patterns = [];

  for (let start = 0; start < candles.length - 25; start += 10) {
    const end = Math.min(start + 50, candles.length);

    const highs = swingHighs.filter(s => s.index >= start && s.index < end);
    const lows = swingLows.filter(s => s.index >= start && s.index < end);

    if (highs.length < 2 || lows.length < 2) continue;

    const highSlope = (highs[highs.length - 1].price - highs[0].price) / (highs[highs.length - 1].index - highs[0].index);
    const lowSlope = (lows[lows.length - 1].price - lows[0].price) / (lows[lows.length - 1].index - lows[0].index);

    const tolerance = 0.00005;

    // Rising Wedge: both lines rising, converging (bearish)
    if (highSlope > tolerance && lowSlope > tolerance && highSlope < lowSlope * 3) {
      patterns.push({
        name: 'Rising Wedge',
        type: 'chart',
        direction: 'bearish',
        startIndex: Math.min(highs[0].index, lows[0].index),
        endIndex: Math.max(highs[highs.length - 1].index, lows[lows.length - 1].index),
        confidence: 68,
        keyLevels: [highs[highs.length - 1].price, lows[0].price],
        entryPrice: lows[lows.length - 1].price,
        stopLoss: highs[highs.length - 1].price,
        takeProfit: lows[0].price,
      });
    }
    // Falling Wedge: both lines falling, converging (bullish)
    else if (highSlope < -tolerance && lowSlope < -tolerance && lowSlope < highSlope * 3) {
      patterns.push({
        name: 'Falling Wedge',
        type: 'chart',
        direction: 'bullish',
        startIndex: Math.min(highs[0].index, lows[0].index),
        endIndex: Math.max(highs[highs.length - 1].index, lows[lows.length - 1].index),
        confidence: 68,
        keyLevels: [highs[0].price, lows[lows.length - 1].price],
        entryPrice: highs[highs.length - 1].price,
        stopLoss: lows[lows.length - 1].price,
        takeProfit: highs[0].price,
      });
    }
  }
  return patterns;
}

function detectCupAndHandle(candles, swingHighs, swingLows) {
  const patterns = [];

  // Look for U-shaped dip followed by small pullback
  for (let i = 30; i < candles.length - 10; i++) {
    // The cup: find a rounded bottom pattern
    const cupStart = i - 30;
    const cupEnd = i;

    const leftRim = candles[cupStart].high;
    const rightRim = candles[cupEnd].high;

    // Rims should be roughly equal
    if (Math.abs(leftRim - rightRim) / leftRim > 0.03) continue;

    // Find the cup bottom
    let cupBottom = Infinity;
    let cupBottomIdx = cupStart;
    for (let j = cupStart; j <= cupEnd; j++) {
      if (candles[j].low < cupBottom) {
        cupBottom = candles[j].low;
        cupBottomIdx = j;
      }
    }

    // Bottom should be in the middle-ish
    const midIdx = (cupStart + cupEnd) / 2;
    if (Math.abs(cupBottomIdx - midIdx) > (cupEnd - cupStart) * 0.3) continue;

    // Cup depth should be 15-50% of the price
    const depth = (leftRim - cupBottom) / leftRim;
    if (depth < 0.02 || depth > 0.5) continue;

    // Handle: small pullback after right rim (5-15 candles)
    const handleEnd = Math.min(cupEnd + 15, candles.length - 1);
    const handleCandles = candles.slice(cupEnd, handleEnd + 1);
    if (handleCandles.length < 3) continue;

    const handleLow = Math.min(...handleCandles.map(c => c.low));
    const handleDepth = (rightRim - handleLow) / rightRim;

    // Handle should retrace less than 50% of the cup
    if (handleDepth > depth * 0.5) continue;

    const breakoutLevel = Math.max(leftRim, rightRim);

    patterns.push({
      name: 'Cup & Handle',
      type: 'chart',
      direction: 'bullish',
      startIndex: cupStart,
      endIndex: handleEnd,
      confidence: 74,
      keyLevels: [leftRim, cupBottom, rightRim, handleLow, breakoutLevel],
      entryPrice: breakoutLevel,
      stopLoss: handleLow,
      takeProfit: breakoutLevel + (breakoutLevel - cupBottom),
    });
  }
  return patterns;
}


// ─────────────────────────────────────────────
// MAIN DETECTION ENGINE
// ─────────────────────────────────────────────

const CANDLESTICK_DETECTORS = [
  detectDoji,
  detectHammer,
  detectInvertedHammer,
  detectShootingStar,
  detectHangingMan,
  detectBullishEngulfing,
  detectBearishEngulfing,
  detectTweezerTop,
  detectTweezerBottom,
  detectMorningStar,
  detectEveningStar,
  detectThreeWhiteSoldiers,
  detectThreeBlackCrows,
  detectBullishHarami,
  detectBearishHarami,
];

export class PatternRecognition {

  /**
   * Detect all patterns in the given OHLCV data.
   * @param {Array} candles - Array of {time, open, high, low, close, volume}
   * @returns {Array} Detected patterns sorted by index (most recent first)
   */
  static detectAll(candles) {
    if (!candles || candles.length < 5) return [];

    const patterns = [];

    // 1. Detect candlestick patterns
    for (let i = 0; i < candles.length; i++) {
      for (const detector of CANDLESTICK_DETECTORS) {
        const pattern = detector(candles, i);
        if (pattern) {
          pattern.time = candles[pattern.endIndex].time;
          patterns.push(pattern);
        }
      }
    }

    // 2. Find swing points for chart patterns
    const lookback = Math.min(5, Math.floor(candles.length / 10));
    const { swingHighs, swingLows } = findSwingPoints(candles, Math.max(2, lookback));

    // 3. Detect chart patterns
    patterns.push(...detectDoubleTop(candles, swingHighs));
    patterns.push(...detectDoubleBottom(candles, swingLows));
    patterns.push(...detectHeadAndShoulders(candles, swingHighs, swingLows));
    patterns.push(...detectInverseHeadAndShoulders(candles, swingHighs, swingLows));
    patterns.push(...detectTriangles(candles, swingHighs, swingLows));
    patterns.push(...detectFlags(candles));
    patterns.push(...detectWedges(candles, swingHighs, swingLows));
    patterns.push(...detectCupAndHandle(candles, swingHighs, swingLows));

    // Add time to chart patterns that don't have it
    for (const p of patterns) {
      if (!p.time && p.endIndex < candles.length) {
        p.time = candles[p.endIndex].time;
      }
    }

    // Sort by most recent first
    patterns.sort((a, b) => (b.time || 0) - (a.time || 0));

    return patterns;
  }

  /**
   * Detect only candlestick patterns.
   */
  static detectCandlestickPatterns(candles) {
    const patterns = [];
    for (let i = 0; i < candles.length; i++) {
      for (const detector of CANDLESTICK_DETECTORS) {
        const pattern = detector(candles, i);
        if (pattern) {
          pattern.time = candles[pattern.endIndex].time;
          patterns.push(pattern);
        }
      }
    }
    return patterns.sort((a, b) => b.time - a.time);
  }

  /**
   * Detect only chart patterns.
   */
  static detectChartPatterns(candles) {
    const lookback = Math.min(5, Math.floor(candles.length / 10));
    const { swingHighs, swingLows } = findSwingPoints(candles, Math.max(2, lookback));

    const patterns = [
      ...detectDoubleTop(candles, swingHighs),
      ...detectDoubleBottom(candles, swingLows),
      ...detectHeadAndShoulders(candles, swingHighs, swingLows),
      ...detectInverseHeadAndShoulders(candles, swingHighs, swingLows),
      ...detectTriangles(candles, swingHighs, swingLows),
      ...detectFlags(candles),
      ...detectWedges(candles, swingHighs, swingLows),
      ...detectCupAndHandle(candles, swingHighs, swingLows),
    ];

    for (const p of patterns) {
      if (!p.time && p.endIndex < candles.length) {
        p.time = candles[p.endIndex].time;
      }
    }

    return patterns.sort((a, b) => (b.time || 0) - (a.time || 0));
  }
}
