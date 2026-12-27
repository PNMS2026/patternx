/**
 * AIService — Integrates Gemini and NVIDIA NIM APIs for pattern analysis.
 *
 * Gemini: Primary analysis & reasoning (pattern confluences, market context)
 * NVIDIA NIM: Cross-validation & second opinion
 */

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export class AIService {

  /**
   * Full market analysis using both AI providers.
   */
  static async analyzeMarket(symbol, timeframe, candles, patterns, liquidity) {
    const context = this._buildContext(symbol, timeframe, candles, patterns, liquidity);

    const [geminiResult, nimResult] = await Promise.allSettled([
      this._callGemini(context),
      this._callNvidia(context),
    ]);

    return {
      gemini: geminiResult.status === 'fulfilled' ? geminiResult.value : { error: geminiResult.reason?.message },
      nvidia: nimResult.status === 'fulfilled' ? nimResult.value : { error: nimResult.reason?.message },
      timestamp: Date.now(),
    };
  }

  /**
   * AI analysis of a specific pattern.
   */
  static async analyzePattern(pattern, candles, liquidity) {
    const prompt = `You are an expert technical analyst. Analyze this detected pattern and provide trading insight.

**Pattern Detected:** ${pattern.name}
**Direction:** ${pattern.direction}
**Confidence:** ${pattern.confidence}%
**Entry Price:** ${pattern.entryPrice}
**Stop Loss:** ${pattern.stopLoss}
**Take Profit:** ${pattern.takeProfit}

**Recent Price Action (last 10 candles):**
${candles.slice(-10).map(c => `  ${new Date(c.time * 1000).toISOString().split('T')[0]}: O=${c.open.toFixed(2)} H=${c.high.toFixed(2)} L=${c.low.toFixed(2)} C=${c.close.toFixed(2)}`).join('\n')}

**Nearby Liquidity Structures:**
- Order Blocks: ${liquidity.orderBlocks?.slice(-3).map(ob => `${ob.direction} OB at ${ob.zone.low.toFixed(2)}-${ob.zone.high.toFixed(2)} (${ob.status})`).join(', ') || 'None'}
- Fair Value Gaps: ${liquidity.fvgs?.slice(-3).map(fvg => `${fvg.direction} FVG at ${fvg.zone.low.toFixed(2)}-${fvg.zone.high.toFixed(2)} (${fvg.status})`).join(', ') || 'None'}

Provide:
1. Pattern validity assessment (is this a high-quality setup?)
2. Key confluences with liquidity structures
3. Risk assessment (1-10 scale)
4. Recommendation (strong buy/buy/neutral/sell/strong sell)
5. Key levels to watch

Keep your response concise and actionable (under 200 words).`;

    const result = await this._callGemini({ prompt });
    return result;
  }

  /**
   * Detect confluences between patterns and liquidity.
   */
  static async detectConfluences(symbol, timeframe, patterns, liquidity) {
    const confluences = [];

    // Algorithmic confluence detection
    for (const pattern of patterns.slice(0, 20)) {
      const patternPrice = pattern.entryPrice || pattern.keyLevels?.[0];
      if (!patternPrice) continue;

      // Check if pattern aligns with Order Block
      for (const ob of (liquidity.orderBlocks || [])) {
        if (ob.status === 'fresh' &&
            pattern.direction === ob.direction &&
            patternPrice >= ob.zone.low && patternPrice <= ob.zone.high) {
          confluences.push({
            type: 'pattern_at_ob',
            pattern: pattern.name,
            ob: ob,
            direction: pattern.direction,
            strength: 'high',
            description: `${pattern.name} formed at a fresh ${ob.direction} Order Block (${ob.zone.low.toFixed(2)}-${ob.zone.high.toFixed(2)})`,
          });
        }
      }

      // Check if pattern aligns with FVG
      for (const fvg of (liquidity.fvgs || [])) {
        if (fvg.status !== 'filled' &&
            pattern.direction === fvg.direction &&
            patternPrice >= fvg.zone.low && patternPrice <= fvg.zone.high) {
          confluences.push({
            type: 'pattern_at_fvg',
            pattern: pattern.name,
            fvg: fvg,
            direction: pattern.direction,
            strength: 'medium',
            description: `${pattern.name} at ${fvg.direction} FVG (${fvg.zone.low.toFixed(2)}-${fvg.zone.high.toFixed(2)}, ${fvg.fillPercentage}% filled)`,
          });
        }
      }

      // Check if in Premium/Discount zone alignment
      if (liquidity.zones) {
        const zone = liquidity.zones;
        if (pattern.direction === 'bullish' && zone.zone === 'discount') {
          confluences.push({
            type: 'pattern_in_discount',
            pattern: pattern.name,
            direction: 'bullish',
            strength: 'medium',
            description: `Bullish ${pattern.name} in Discount Zone (${zone.percentile}th percentile)`,
          });
        }
        if (pattern.direction === 'bearish' && zone.zone === 'premium') {
          confluences.push({
            type: 'pattern_in_premium',
            pattern: pattern.name,
            direction: 'bearish',
            strength: 'medium',
            description: `Bearish ${pattern.name} in Premium Zone (${zone.percentile}th percentile)`,
          });
        }
      }
    }

    // Get AI assessment of confluences if there are any
    if (confluences.length > 0 && process.env.GEMINI_API_KEY) {
      try {
        const aiPrompt = `Analyze these trading confluences for ${symbol} (${timeframe}):

${confluences.map((c, i) => `${i + 1}. ${c.description}`).join('\n')}

Rate the overall setup quality (1-10) and provide a brief analysis (under 100 words).`;

        const aiResult = await this._callGemini({ prompt: aiPrompt });
        return { confluences, aiAssessment: aiResult.text };
      } catch (e) {
        return { confluences, aiAssessment: null };
      }
    }

    return { confluences, aiAssessment: null };
  }

  /**
   * Build context string for AI analysis.
   */
  static _buildContext(symbol, timeframe, candles, patterns, liquidity) {
    const recentCandles = candles.slice(-20);
    const topPatterns = patterns.slice(0, 10);
    const currentPrice = recentCandles[recentCandles.length - 1]?.close;

    const prompt = `You are a professional trading analyst specializing in ${symbol}. Analyze the current market state and provide actionable insights.

## Current Market Data (${timeframe} timeframe)
**Current Price:** ${currentPrice?.toFixed(2)}
**Last 20 Candles:**
${recentCandles.map(c => `  ${new Date(c.time * 1000).toISOString().slice(0, 16)}: O=${c.open.toFixed(2)} H=${c.high.toFixed(2)} L=${c.low.toFixed(2)} C=${c.close.toFixed(2)} V=${c.volume}`).join('\n')}

## Detected Patterns (Most Recent)
${topPatterns.map(p => `- **${p.name}** (${p.direction}, confidence: ${p.confidence}%) at index ${p.endIndex}`).join('\n') || 'No patterns detected'}

## Liquidity Analysis
- **Zone:** ${liquidity.zones?.zone || 'N/A'} (${liquidity.zones?.percentile || 0}th percentile)
- **Order Blocks:** ${liquidity.orderBlocks?.filter(ob => ob.status === 'fresh').length || 0} fresh OBs
- **FVGs:** ${liquidity.fvgs?.filter(f => f.status !== 'filled').length || 0} unfilled FVGs
- **Recent Sweeps:** ${liquidity.sweeps?.length || 0}
- **BOS Signals:** ${liquidity.bos?.slice(-3).map(b => `${b.direction} at ${b.level.toFixed(2)}`).join(', ') || 'None'}
- **ChoCH Signals:** ${liquidity.choch?.slice(-2).map(c => `${c.direction} at ${c.level.toFixed(2)}`).join(', ') || 'None'}

## Your Analysis Should Include:
1. **Market Bias** (Bullish / Bearish / Neutral) with reasoning
2. **Key Levels** to watch (support/resistance)
3. **Pattern Confluences** (which patterns align with liquidity?)
4. **Risk Assessment** (1-10)
5. **Top Trade Setup** (if any — entry, SL, TP, reasoning)
6. **What to avoid** (common traps in this setup)

Keep response concise and structured (under 300 words). Use markdown formatting.`;

    return { prompt };
  }

  /**
   * Call Gemini API.
   */
  static async _callGemini({ prompt }) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return { text: '⚠️ Gemini API key not configured. Add your key to the .env file.', model: 'none' };
    }

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const url = `${GEMINI_BASE_URL}/models/${model}:generateContent?key=${apiKey}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 2048,
          },
        }),
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API error: ${response.status} — ${errorText}`);
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';

      return { text, model, provider: 'gemini' };
    } catch (e) {
      console.error('[AI] Gemini error:', e.message);
      return { text: `Error: ${e.message}`, model, provider: 'gemini', error: true };
    }
  }

  /**
   * Call NVIDIA NIM API (OpenAI-compatible format).
   */
  static async _callNvidia({ prompt }) {
    const apiKey = process.env.NVIDIA_NIM_API_KEY;
    if (!apiKey || apiKey === 'your_nvidia_nim_api_key_here') {
      return { text: '⚠️ NVIDIA NIM API key not configured. Add your key to the .env file.', model: 'none' };
    }

    const model = process.env.NVIDIA_NIM_MODEL || 'meta/llama-3.3-70b-instruct';
    const url = `${NVIDIA_BASE_URL}/chat/completions`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content: 'You are an expert financial markets analyst specializing in technical analysis, Smart Money Concepts, and pattern recognition for Gold (XAUUSD) and Bitcoin (BTC). Provide concise, actionable analysis.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.3,
          max_tokens: 2048,
        }),
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`NVIDIA NIM error: ${response.status} — ${errorText}`);
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || 'No response generated.';

      return { text, model, provider: 'nvidia' };
    } catch (e) {
      console.error('[AI] NVIDIA NIM error:', e.message);
      return { text: `Error: ${e.message}`, model, provider: 'nvidia', error: true };
    }
  }
}
