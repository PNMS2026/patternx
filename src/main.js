/**
 * PatternX — Main Application Entry Point
 *
 * Initializes all components, manages state, handles user interactions,
 * and coordinates data flow between the API, chart, and panels.
 */

import { api } from './utils/api.js';
import { ChartManager } from './components/chart.js';
import { PatternTable } from './components/patternTable.js';
import { StatsPanel } from './components/statsPanel.js';
import { LiquidityPanel } from './components/liquidityPanel.js';
import { AIPanel } from './components/aiPanel.js';

// ── App State ─────────────────────────────────────────────────
const state = {
  symbol: 'XAUUSD',
  timeframe: '1h',
  candles: [],
  patterns: [],
  aggregatedStats: [],
  liquidity: null,
  ws: null,
};

// ── Components ────────────────────────────────────────────────
const chart = new ChartManager('chartContainer');
const patternTable = new PatternTable();
const statsPanel = new StatsPanel();
const liquidityPanel = new LiquidityPanel();
const aiPanel = new AIPanel();

// ── Initialize ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initChart();
  initEventListeners();
  aiPanel.init();
  loadData();
  connectWebSocket();
  checkHealth();
});

function initChart() {
  chart.init();
}

// ── Event Listeners ───────────────────────────────────────────
function initEventListeners() {
  // Symbol tabs
  document.querySelectorAll('.symbol-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.symbol-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      state.symbol = tab.dataset.symbol;
      loadData();
    });
  });

  // Timeframe tabs
  document.querySelectorAll('.tf-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tf-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.timeframe = btn.dataset.tf;
      loadData();
    });
  });

  // Refresh button
  document.getElementById('btnRefresh')?.addEventListener('click', () => {
    loadData(true);
  });

  // Min rate slider
  const slider = document.getElementById('minRateSlider');
  const sliderValue = document.getElementById('minRateValue');
  slider?.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    sliderValue.textContent = `${val}%`;
    patternTable.setFilters({ minRate: val });
  });

  // Direction filter
  document.querySelectorAll('#directionFilter .filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#directionFilter .filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      patternTable.setFilters({ direction: btn.dataset.value });
    });
  });

  // Type filter
  document.querySelectorAll('#typeFilter .filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#typeFilter .filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      patternTable.setFilters({ type: btn.dataset.value });
    });
  });

  // Chart toggles
  document.getElementById('showPatterns')?.addEventListener('change', (e) => {
    chart.togglePatterns(e.target.checked);
    if (e.target.checked) {
      chart.setPatternMarkers(state.patterns);
    } else {
      chart.setPatternMarkers([]);
    }
  });

  document.getElementById('showLiquidity')?.addEventListener('change', (e) => {
    chart.toggleLiquidity(e.target.checked);
    if (e.target.checked) {
      chart.setLiquidityZones(state.liquidity);
    } else {
      chart.setLiquidityZones(null);
    }
  });

  document.getElementById('showVolume')?.addEventListener('change', (e) => {
    chart.toggleVolume(e.target.checked);
    if (e.target.checked && state.candles.length) {
      // Re-set data to show volume
      chart.setData(state.candles);
    }
  });

  // AI Analyze button (using event delegation since button gets re-rendered)
  document.getElementById('aiPanel')?.addEventListener('click', (e) => {
    if (e.target.closest('#btnAnalyze')) {
      runAIAnalysis();
    }
  });

  // Table sorting
  document.querySelectorAll('.data-table th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      patternTable.sort(th.dataset.sort);
    });
  });
}

// ── Data Loading ──────────────────────────────────────────────
async function loadData(forceRefresh = false) {
  showLoading('Fetching market data...');

  try {
    // Fetch patterns (includes candles, patterns, backtest results, and liquidity)
    const url = forceRefresh
      ? `/api/data/${state.symbol}/${state.timeframe}?refresh=true`
      : null;

    // If force refresh, refresh data first
    if (forceRefresh) {
      updateLoaderText('Refreshing from source...');
      await api.getData(state.symbol, state.timeframe + '?refresh=true').catch(() => {});
    }

    updateLoaderText('Detecting patterns...');
    const result = await api.getPatterns(state.symbol, state.timeframe);

    // Get candles
    const dataResult = await api.getData(state.symbol, state.timeframe);
    state.candles = dataResult.data || [];
    state.patterns = result.patterns || [];
    state.aggregatedStats = result.aggregatedStats || [];
    state.liquidity = result.liquidity || null;

    // Update chart
    chart.setData(state.candles);
    chart.setPatternMarkers(state.patterns);
    chart.setLiquidityZones(state.liquidity);

    // Update panels
    patternTable.render(state.aggregatedStats);
    statsPanel.render(state.aggregatedStats);
    liquidityPanel.render(state.liquidity);

    // Update price display
    updatePrice(state.symbol, state.candles);

    // Update status
    updateStatus(dataResult.source, true);

    hideLoading();

  } catch (e) {
    console.error('Failed to load data:', e);
    updateStatus('error', false);
    hideLoading();

    // Still try to show what we can
    const tbody = document.getElementById('patternTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="8" class="empty-state">Error loading data: ${e.message}</td></tr>`;
    }
  }
}

// ── AI Analysis ───────────────────────────────────────────────
async function runAIAnalysis() {
  aiPanel.showLoading();

  try {
    const result = await api.analyze(state.symbol, state.timeframe);
    aiPanel.showResult(result);
  } catch (e) {
    aiPanel.showError(e.message);
  }
}

// ── WebSocket for Live Data ───────────────────────────────────
function connectWebSocket() {
  try {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/ws`;
    state.ws = new WebSocket(wsUrl);

    state.ws.onopen = () => {
      console.log('[WS] Connected');
      // Subscribe to current symbol/timeframe
      state.ws.send(JSON.stringify({
        action: 'subscribe',
        symbol: state.symbol,
        timeframe: state.timeframe,
      }));
    };

    state.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'candle_update' && msg.symbol === state.symbol && msg.timeframe === state.timeframe) {
          chart.updateCandle(msg.candle);
          updatePrice(msg.symbol, null, msg.candle);
        }
      } catch (e) {}
    };

    state.ws.onclose = () => {
      console.log('[WS] Disconnected, reconnecting in 5s...');
      setTimeout(connectWebSocket, 5000);
    };

    state.ws.onerror = () => {};
  } catch (e) {
    console.error('[WS] Connection error:', e);
  }
}

// ── Health Check ──────────────────────────────────────────────
async function checkHealth() {
  try {
    const health = await api.health();
    updateStatus(health.mt5Connected ? 'mt5' : 'yahoo', true);
  } catch (e) {
    updateStatus('offline', false);
  }
}

// ── UI Helpers ────────────────────────────────────────────────
function showLoading(text) {
  const overlay = document.getElementById('loadingOverlay');
  const sub = document.getElementById('loaderSub');
  if (overlay) overlay.classList.remove('hidden');
  if (sub) sub.textContent = text || 'Loading...';
}

function hideLoading() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.classList.add('hidden');
}

function updateLoaderText(text) {
  const sub = document.getElementById('loaderSub');
  if (sub) sub.textContent = text;
}

function updateStatus(source, connected) {
  const dot = document.getElementById('statusDot');
  const text = document.getElementById('statusText');
  if (!dot || !text) return;

  if (connected) {
    dot.className = 'status-dot connected';
    if (source === 'mt5') {
      text.textContent = 'MT5 Connected';
    } else if (source === 'yahoo') {
      text.textContent = 'Yahoo Finance';
    } else {
      text.textContent = 'Connected';
    }
  } else {
    dot.className = 'status-dot disconnected';
    text.textContent = source === 'offline' ? 'Offline' : 'Error';
  }
}

function updatePrice(symbol, candles, singleCandle) {
  const price = singleCandle?.close || candles?.[candles.length - 1]?.close;
  if (!price) return;

  const priceEl = document.getElementById(`price${symbol}`);
  if (priceEl) {
    priceEl.textContent = price.toFixed(symbol === 'BTCUSD' ? 2 : 2);

    // Flash animation
    priceEl.style.color = 'var(--gold)';
    setTimeout(() => { priceEl.style.color = ''; }, 500);
  }
}
