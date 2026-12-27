import WebSocket from 'ws';

/**
 * MT5Client — Connects to the Python MT5 bridge via WebSocket.
 * Provides methods to fetch historical data and subscribe to live candle updates.
 */
export class MT5Client {
  static instance = null;

  constructor(host = 'localhost', port = 8765) {
    this.url = `ws://${host}:${port}`;
    this.ws = null;
    this.isConnected = false;
    this.pendingRequests = new Map();
    this.subscriptionCallbacks = new Map();
    this.requestId = 0;
    this.reconnectTimer = null;
    this.onReconnect = null;  // Called after successful reconnect
  }

  async connect() {
    return new Promise((resolve) => {
      try {
        this.ws = new WebSocket(this.url);

        this.ws.on('open', () => {
          console.log('[MT5Client] Connected to MT5 Bridge');
          this.isConnected = true;
          resolve(true);
        });

        this.ws.on('message', (data) => {
          try {
            const msg = JSON.parse(data);
            this._handleMessage(msg);
          } catch (e) {
            console.error('[MT5Client] Parse error:', e.message);
          }
        });

        this.ws.on('close', () => {
          console.log('[MT5Client] Disconnected from MT5 Bridge');
          this.isConnected = false;
          this._scheduleReconnect();
        });

        this.ws.on('error', (err) => {
          this.isConnected = false;
          resolve(false);
        });

        // Timeout if connection takes too long
        setTimeout(() => {
          if (!this.isConnected) resolve(false);
        }, 5000);
      } catch (e) {
        resolve(false);
      }
    });
  }

  _scheduleReconnect() {
    if (this.reconnectTimer) return;
    this._reconnectAttempts = (this._reconnectAttempts || 0) + 1;
    const delay = Math.min(60000, 10000 * this._reconnectAttempts); // exponential backoff up to 60s
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this._reconnectAttempts <= 3) {
        console.log(`[MT5Client] Attempting reconnect (#${this._reconnectAttempts})...`);
      }
      this.connect().then(ok => {
        if (ok) {
          this._reconnectAttempts = 0;
          console.log('[MT5Client] Reconnected successfully!');
          if (this.onReconnect) this.onReconnect();
        }
      });
    }, delay);
  }

  _handleMessage(msg) {
    if (msg.type === 'historical_data') {
      const key = `hist_${msg.symbol}_${msg.timeframe}`;
      const resolve = this.pendingRequests.get(key);
      if (resolve) {
        resolve(msg.data);
        this.pendingRequests.delete(key);
      }
    } else if (msg.type === 'candle_update') {
      const key = `${msg.symbol}_${msg.timeframe}`;
      const callback = this.subscriptionCallbacks.get(key);
      if (callback) {
        callback(msg.candle, msg.isNewCandle);
      }
    } else if (msg.type === 'tick') {
      const key = `tick_${msg.symbol}`;
      const resolve = this.pendingRequests.get(key);
      if (resolve) {
        resolve(msg.data);
        this.pendingRequests.delete(key);
      }
    }
  }

  async getHistoricalData(symbol, timeframe, bars = 5000) {
    if (!this.isConnected) return null;

    return new Promise((resolve) => {
      const key = `hist_${symbol}_${timeframe}`;
      this.pendingRequests.set(key, resolve);

      this.ws.send(JSON.stringify({
        action: 'get_historical',
        symbol,
        timeframe,
        bars,
      }));

      // Timeout after 30 seconds
      setTimeout(() => {
        if (this.pendingRequests.has(key)) {
          this.pendingRequests.delete(key);
          resolve(null);
        }
      }, 30000);
    });
  }

  subscribe(symbol, timeframe, callback) {
    const key = `${symbol}_${timeframe}`;
    this.subscriptionCallbacks.set(key, callback);

    if (this.isConnected) {
      this.ws.send(JSON.stringify({
        action: 'subscribe',
        symbol,
        timeframe,
      }));
    }
  }

  unsubscribe(symbol, timeframe) {
    const key = `${symbol}_${timeframe}`;
    this.subscriptionCallbacks.delete(key);

    if (this.isConnected) {
      this.ws.send(JSON.stringify({
        action: 'unsubscribe',
        symbol,
        timeframe,
      }));
    }
  }
}
