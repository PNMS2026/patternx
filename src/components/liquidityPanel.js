/**
 * LiquidityPanel — Renders Order Blocks, FVGs, Sweeps, BOS/ChoCH, and zones.
 */
export class LiquidityPanel {
  render(liquidity) {
    const container = document.getElementById('liquidityContent');
    if (!container) return;

    if (!liquidity) {
      container.innerHTML = '<div class="stats-loading">No liquidity data</div>';
      return;
    }

    let html = '';

    // Premium / Discount Zone
    if (liquidity.zones) {
      const z = liquidity.zones;
      const zoneClass = z.zone === 'premium' ? 'premium' : 'discount';
      html += `
        <div class="zone-indicator ${zoneClass}">
          <span class="zone-text">${z.zone === 'premium' ? '🔴 Premium Zone' : '🟢 Discount Zone'}</span>
          <span class="zone-pct">${z.percentile}th pct | EQ: ${z.equilibrium.toFixed(2)}</span>
        </div>
      `;
    }

    // Order Blocks
    const freshOBs = (liquidity.orderBlocks || []).filter(ob => ob.status === 'fresh');
    const mitigatedOBs = (liquidity.orderBlocks || []).filter(ob => ob.status === 'mitigated');
    html += `
      <div class="liq-section">
        <div class="liq-section-title">📦 Order Blocks <span class="badge">${freshOBs.length} fresh</span></div>
        ${freshOBs.slice(-5).map(ob => `
          <div class="liq-item">
            <div class="liq-label">
              <span class="liq-dot ${ob.direction}"></span>
              <span>${ob.direction === 'bullish' ? '🟢' : '🔴'} ${ob.zone.low.toFixed(2)} - ${ob.zone.high.toFixed(2)}</span>
            </div>
            <span class="liq-badge fresh">Fresh</span>
          </div>
        `).join('')}
        ${mitigatedOBs.slice(-3).map(ob => `
          <div class="liq-item" style="opacity:0.5">
            <div class="liq-label">
              <span class="liq-dot ${ob.direction}"></span>
              <span>${ob.zone.low.toFixed(2)} - ${ob.zone.high.toFixed(2)}</span>
            </div>
            <span class="liq-badge mitigated">Mitigated</span>
          </div>
        `).join('')}
        ${freshOBs.length === 0 && mitigatedOBs.length === 0 ? '<div class="liq-item"><span style="color:var(--text-muted)">No order blocks detected</span></div>' : ''}
      </div>
    `;

    // Fair Value Gaps
    const activeFVGs = (liquidity.fvgs || []).filter(f => f.status !== 'filled');
    html += `
      <div class="liq-section">
        <div class="liq-section-title">⚡ Fair Value Gaps <span class="badge">${activeFVGs.length}</span></div>
        ${activeFVGs.slice(-5).map(fvg => `
          <div class="liq-item">
            <div class="liq-label">
              <span class="liq-dot ${fvg.direction}"></span>
              <span>${fvg.direction === 'bullish' ? '🟢' : '🔴'} ${fvg.zone.low.toFixed(2)} - ${fvg.zone.high.toFixed(2)}</span>
            </div>
            <span class="liq-badge ${fvg.status === 'unfilled' ? 'unfilled' : 'partially'}">${fvg.fillPercentage}%</span>
          </div>
        `).join('')}
        ${activeFVGs.length === 0 ? '<div class="liq-item"><span style="color:var(--text-muted)">No active FVGs</span></div>' : ''}
      </div>
    `;

    // Liquidity Sweeps
    const sweeps = liquidity.sweeps || [];
    if (sweeps.length > 0) {
      html += `
        <div class="liq-section">
          <div class="liq-section-title">💧 Recent Sweeps <span class="badge">${sweeps.length}</span></div>
          ${sweeps.slice(-5).map(sw => `
            <div class="liq-item">
              <div class="liq-label">
                <span class="liq-dot ${sw.direction}"></span>
                <span>${sw.direction === 'bullish' ? '↕ Sell-side' : '↕ Buy-side'} @ ${sw.level.toFixed(2)}</span>
              </div>
              <span class="liq-value">${sw.strength}%</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    // BOS / ChoCH
    const bos = liquidity.bos || [];
    const choch = liquidity.choch || [];
    if (bos.length > 0 || choch.length > 0) {
      html += `
        <div class="liq-section">
          <div class="liq-section-title">📊 Structure</div>
          ${bos.slice(-3).map(b => `
            <div class="liq-item">
              <div class="liq-label">
                <span class="liq-dot ${b.direction}"></span>
                <span>BOS ${b.direction === 'bullish' ? '▲' : '▼'} @ ${b.level.toFixed(2)}</span>
              </div>
            </div>
          `).join('')}
          ${choch.slice(-2).map(c => `
            <div class="liq-item" style="border-left: 2px solid ${c.direction === 'bullish' ? 'var(--bullish)' : 'var(--bearish)'}">
              <div class="liq-label">
                <span class="liq-dot ${c.direction}"></span>
                <span>CHoCH ${c.direction === 'bullish' ? '▲' : '▼'} @ ${c.level.toFixed(2)}</span>
              </div>
              <span class="liq-value" style="color: ${c.direction === 'bullish' ? 'var(--bullish)' : 'var(--bearish)'}">⚠️</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    container.innerHTML = html;
  }
}
