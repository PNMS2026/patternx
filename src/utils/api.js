/**
 * API Client — Centralized fetch wrapper for all backend routes.
 */

const BASE_URL = '/api';

async function request(url, options = {}) {
  try {
    const response = await fetch(`${BASE_URL}${url}`, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: response.statusText }));
      throw new Error(error.error || `HTTP ${response.status}`);
    }

    return await response.json();
  } catch (e) {
    console.error(`[API] ${url} failed:`, e.message);
    throw e;
  }
}

export const api = {
  // Data
  getData: (symbol, timeframe) => request(`/data/${symbol}/${timeframe}`),
  refreshData: (symbol) => request(`/data/refresh/${symbol}`, { method: 'POST' }),

  // Patterns
  getPatterns: (symbol, timeframe) => request(`/patterns/${symbol}/${timeframe}`),
  getStats: () => request('/patterns/stats/all'),
  filterPatterns: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/patterns/filter/search?${qs}`);
  },
  getLiquidity: (symbol, timeframe) => request(`/patterns/liquidity/${symbol}/${timeframe}`),

  // AI
  analyze: (symbol, timeframe) => request('/ai/analyze', {
    method: 'POST',
    body: JSON.stringify({ symbol, timeframe }),
  }),
  patternInsight: (symbol, timeframe, patternIndex) => request('/ai/pattern-insight', {
    method: 'POST',
    body: JSON.stringify({ symbol, timeframe, patternIndex }),
  }),
  getConfluences: (symbol, timeframe) => request(`/ai/confluence/${symbol}/${timeframe}`),

  // Health
  health: () => request('/health'),
};
