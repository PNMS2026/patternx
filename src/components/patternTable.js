/**
 * PatternTable — Renders the sortable/filterable pattern statistics table.
 */
export class PatternTable {
  constructor() {
    this.data = [];
    this.sortField = 'successRate';
    this.sortAsc = false;
    this.filters = { minRate: 60, direction: 'all', type: 'all' };
  }

  render(stats) {
    this.data = stats || [];
    this._updateTable();
    this._updateCount();
  }

  setFilters(filters) {
    Object.assign(this.filters, filters);
    this._updateTable();
    this._updateCount();
  }

  sort(field) {
    if (this.sortField === field) {
      this.sortAsc = !this.sortAsc;
    } else {
      this.sortField = field;
      this.sortAsc = false;
    }
    this._updateTable();
  }

  _getFilteredData() {
    return this.data.filter(s => {
      if (s.successRate < this.filters.minRate) return false;
      if (this.filters.direction !== 'all' && s.direction !== this.filters.direction) return false;
      if (this.filters.type !== 'all' && s.patternType !== this.filters.type) return false;
      return true;
    });
  }

  _updateTable() {
    const tbody = document.getElementById('patternTableBody');
    if (!tbody) return;

    let filtered = this._getFilteredData();

    // Sort
    filtered.sort((a, b) => {
      const va = a[this.sortField] ?? 0;
      const vb = b[this.sortField] ?? 0;
      if (typeof va === 'string') return this.sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      return this.sortAsc ? va - vb : vb - va;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No patterns match your filters</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(s => `
      <tr data-pattern="${s.patternName}">
        <td>
          <span class="dir-${s.direction}" style="margin-right:4px">${s.direction === 'bullish' ? '▲' : '▼'}</span>
          ${s.patternName}
        </td>
        <td class="dir-${s.direction}">${s.direction === 'bullish' ? '🟢' : '🔴'}</td>
        <td class="${this._rateClass(s.successRate)} mono">${s.successRate.toFixed(1)}%</td>
        <td class="mono">${s.totalOccurrences}</td>
        <td class="mono ${s.avgReturn >= 0 ? 'dir-bullish' : 'dir-bearish'}">${s.avgReturn >= 0 ? '+' : ''}${s.avgReturn.toFixed(2)}%</td>
        <td class="mono">${s.avgRiskReward.toFixed(2)}</td>
        <td class="mono ${s.profitFactor >= 1 ? 'dir-bullish' : 'dir-bearish'}">${s.profitFactor.toFixed(2)}</td>
        <td class="mono ${s.expectancy >= 0 ? 'dir-bullish' : 'dir-bearish'}">${s.expectancy >= 0 ? '+' : ''}${s.expectancy.toFixed(2)}</td>
      </tr>
    `).join('');
  }

  _updateCount() {
    const el = document.getElementById('patternCount');
    if (el) el.textContent = this._getFilteredData().length;
  }

  _rateClass(rate) {
    if (rate >= 70) return 'rate-high';
    if (rate >= 50) return 'rate-medium';
    return 'rate-low';
  }
}
