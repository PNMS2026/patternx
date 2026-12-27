/**
 * StatsPanel — Renders the top-performing pattern leaderboard with progress bars.
 */
export class StatsPanel {
  render(stats) {
    const container = document.getElementById('statsContent');
    if (!container) return;

    if (!stats || stats.length === 0) {
      container.innerHTML = '<div class="stats-loading">No patterns detected yet</div>';
      return;
    }

    // Sort by success rate, take top 8
    const top = [...stats]
      .filter(s => s.totalOccurrences >= 3)
      .sort((a, b) => b.successRate - a.successRate)
      .slice(0, 8);

    if (top.length === 0) {
      container.innerHTML = '<div class="stats-loading">Not enough data for stats</div>';
      return;
    }

    container.innerHTML = top.map((s, i) => {
      const color = this._getBarColor(s.successRate);
      return `
        <div class="stat-bar">
          <span class="stat-rank">#${i + 1}</span>
          <span class="stat-name">
            <span class="dir-${s.direction}">${s.direction === 'bullish' ? '▲' : '▼'}</span>
            ${s.patternName}
          </span>
          <div class="stat-progress">
            <div class="stat-progress-fill" style="width: ${s.successRate}%; background: ${color};"></div>
          </div>
          <span class="stat-value" style="color: ${color}">${s.successRate.toFixed(1)}%</span>
        </div>
      `;
    }).join('');
  }

  _getBarColor(rate) {
    if (rate >= 70) return '#00E676';
    if (rate >= 60) return '#40C4FF';
    if (rate >= 50) return '#FFB300';
    return '#FF5252';
  }
}
