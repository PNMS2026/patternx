/**
 * AIPanel — Handles AI analysis display and interaction.
 */
export class AIPanel {
  constructor() {
    this.activeProvider = 'gemini';
    this.lastResult = null;
  }

  init() {
    // AI provider tabs
    document.querySelectorAll('.ai-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.ai-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.activeProvider = tab.dataset.provider;
        this._renderResponse();
      });
    });
  }

  showLoading() {
    const container = document.getElementById('aiContent');
    if (container) {
      container.innerHTML = '<div class="ai-loading">Analyzing market data...</div>';
    }
  }

  showResult(result) {
    this.lastResult = result;
    this._renderResponse();
  }

  showError(message) {
    const container = document.getElementById('aiContent');
    if (container) {
      container.innerHTML = `
        <div class="ai-placeholder">
          <p style="color: var(--bearish);">⚠️ ${message}</p>
          <button class="btn btn-primary" id="btnAnalyze">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polygon points="10 8 16 12 10 16 10 8"></polygon></svg>
            Retry Analysis
          </button>
        </div>
      `;
    }
  }

  _renderResponse() {
    const container = document.getElementById('aiContent');
    if (!container || !this.lastResult) return;

    const analysis = this.lastResult.analysis;
    if (!analysis) return;

    const data = this.activeProvider === 'gemini' ? analysis.gemini : analysis.nvidia;

    if (!data || data.error) {
      container.innerHTML = `
        <div class="ai-response">
          <p style="color: var(--bearish);">⚠️ ${data?.text || data?.error || 'Analysis failed'}</p>
        </div>
        <button class="btn btn-primary" id="btnAnalyze" style="margin-top: 12px;">
          Retry Analysis
        </button>
      `;
      return;
    }

    // Simple markdown rendering
    const html = this._renderMarkdown(data.text);

    container.innerHTML = `
      <div class="ai-response">${html}</div>
      <div style="margin-top: 12px; display: flex; justify-content: space-between; align-items: center;">
        <span style="font-size: 0.65rem; color: var(--text-muted);">
          Model: ${data.model || 'Unknown'} | ${new Date().toLocaleTimeString()}
        </span>
        <button class="btn btn-primary" id="btnAnalyze" style="padding: 6px 12px; font-size: 0.75rem;">
          🔄 Re-analyze
        </button>
      </div>
    `;
  }

  _renderMarkdown(text) {
    if (!text) return '';

    return text
      // Headers
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
      // Bold
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      // Italic
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      // Inline code
      .replace(/`(.+?)`/g, '<code>$1</code>')
      // Unordered list
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
      // Numbered list
      .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
      // Paragraphs
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br/>')
      ;
  }
}
