import { createChart, ColorType, CrosshairMode } from 'lightweight-charts';

/**
 * ChartManager — Handles TradingView Lightweight Charts rendering
 * with pattern markers, liquidity zone overlays, and live updates.
 */
export class ChartManager {
  constructor(containerId) {
    this.containerId = containerId;
    this.chart = null;
    this.candleSeries = null;
    this.volumeSeries = null;
    this.markers = [];
    this.pricelines = [];
    this.showPatterns = true;
    this.showLiquidity = true;
    this.showVolume = true;
  }

  init() {
    const container = document.getElementById(this.containerId);
    if (!container) return;

    // Remove any previous chart
    container.innerHTML = '';

    this.chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#8a87a0',
        fontFamily: "'Inter', sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.02)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.02)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(255, 215, 0, 0.2)', labelBackgroundColor: '#FFD700' },
        horzLine: { color: 'rgba(255, 215, 0, 0.2)', labelBackgroundColor: '#FFD700' },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.06)',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.06)',
        scaleMargins: { top: 0.1, bottom: 0.2 },
      },
      handleScroll: { vertTouchDrag: false },
    });

    // Candlestick series
    this.candleSeries = this.chart.addCandlestickSeries({
      upColor: '#00E676',
      downColor: '#FF5252',
      borderUpColor: '#00E676',
      borderDownColor: '#FF5252',
      wickUpColor: '#00E676',
      wickDownColor: '#FF5252',
    });

    // Volume series
    this.volumeSeries = this.chart.addHistogramSeries({
      color: '#40C4FF',
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });

    this.chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });

    // Handle resize
    this._resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        this.chart.applyOptions({ width, height });
      }
    });
    this._resizeObserver.observe(container);
  }

  setData(candles) {
    if (!this.candleSeries || !candles?.length) return;

    this.candleSeries.setData(candles);

    if (this.showVolume) {
      this.volumeSeries.setData(candles.map(c => ({
        time: c.time,
        value: c.volume,
        color: c.close >= c.open
          ? 'rgba(0, 230, 118, 0.15)'
          : 'rgba(255, 82, 82, 0.15)',
      })));
    }

    this.chart.timeScale().fitContent();
  }

  updateCandle(candle) {
    if (!this.candleSeries) return;
    this.candleSeries.update(candle);

    if (this.showVolume) {
      this.volumeSeries.update({
        time: candle.time,
        value: candle.volume,
        color: candle.close >= candle.open
          ? 'rgba(0, 230, 118, 0.15)'
          : 'rgba(255, 82, 82, 0.15)',
      });
    }
  }

  setPatternMarkers(patterns) {
    if (!this.candleSeries || !this.showPatterns) {
      this.candleSeries?.setMarkers([]);
      return;
    }

    const markers = patterns
      .filter(p => p.time)
      .map(p => ({
        time: p.time,
        position: p.direction === 'bullish' ? 'belowBar' : 'aboveBar',
        color: p.direction === 'bullish' ? '#00E676' : '#FF5252',
        shape: p.type === 'candlestick' ? 'circle' : 'square',
        text: p.name.length > 12 ? p.name.slice(0, 10) + '..' : p.name,
      }))
      .sort((a, b) => a.time - b.time);

    // Deduplicate markers at the same time
    const deduped = [];
    const seen = new Set();
    for (const m of markers) {
      const key = `${m.time}_${m.position}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(m);
      }
    }

    this.candleSeries.setMarkers(deduped.slice(-50)); // limit markers
  }

  setLiquidityZones(liquidity) {
    // Remove old price lines
    for (const line of this.pricelines) {
      try { this.candleSeries.removePriceLine(line); } catch (e) {}
    }
    this.pricelines = [];

    if (!this.showLiquidity || !liquidity) return;

    // Fresh Order Blocks as price lines
    const freshOBs = (liquidity.orderBlocks || []).filter(ob => ob.status === 'fresh').slice(-5);
    for (const ob of freshOBs) {
      const line = this.candleSeries.createPriceLine({
        price: ob.direction === 'bullish' ? ob.zone.low : ob.zone.high,
        color: ob.direction === 'bullish' ? 'rgba(0, 230, 118, 0.4)' : 'rgba(255, 82, 82, 0.4)',
        lineWidth: 2,
        lineStyle: 0,
        axisLabelVisible: true,
        title: `OB ${ob.direction === 'bullish' ? '🟢' : '🔴'}`,
      });
      this.pricelines.push(line);
    }

    // Unfilled FVGs
    const unfilledFVGs = (liquidity.fvgs || []).filter(f => f.status !== 'filled').slice(-5);
    for (const fvg of unfilledFVGs) {
      const mid = (fvg.zone.high + fvg.zone.low) / 2;
      const line = this.candleSeries.createPriceLine({
        price: mid,
        color: fvg.direction === 'bullish' ? 'rgba(64, 196, 255, 0.3)' : 'rgba(255, 179, 0, 0.3)',
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: false,
        title: `FVG`,
      });
      this.pricelines.push(line);
    }

    // Premium/Discount equilibrium
    if (liquidity.zones?.equilibrium) {
      const eqLine = this.candleSeries.createPriceLine({
        price: liquidity.zones.equilibrium,
        color: 'rgba(255, 215, 0, 0.25)',
        lineWidth: 1,
        lineStyle: 1,
        axisLabelVisible: true,
        title: 'EQ',
      });
      this.pricelines.push(eqLine);
    }
  }

  togglePatterns(show) {
    this.showPatterns = show;
  }

  toggleLiquidity(show) {
    this.showLiquidity = show;
  }

  toggleVolume(show) {
    this.showVolume = show;
    if (!show) {
      this.volumeSeries.setData([]);
    }
  }

  destroy() {
    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this.chart) {
      this.chart.remove();
      this.chart = null;
    }
  }
}
