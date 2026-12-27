import express from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { WebSocketServer } from 'ws';
import http from 'http';

import dataRoutes from './routes/data.js';
import patternRoutes from './routes/patterns.js';
import aiRoutes from './routes/ai.js';
import { MT5Client } from './services/mt5Client.js';
import { DataService } from './services/dataService.js';

config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// API Routes
app.use('/api/data', dataRoutes);
app.use('/api/patterns', patternRoutes);
app.use('/api/ai', aiRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    mt5Connected: MT5Client.instance?.isConnected ?? false,
    dataStore: DataService.getStoreInfo(),
    timestamp: Date.now(),
  });
});

// Data store info endpoint
app.get('/api/data/store/info', (req, res) => {
  res.json(DataService.getStoreInfo());
});

// Create HTTP server
const server = http.createServer(app);

// WebSocket server for live updates to frontend
const wss = new WebSocketServer({ server, path: '/ws' });
const frontendClients = new Set();

wss.on('connection', (ws) => {
  frontendClients.add(ws);
  console.log(`[WS] Frontend client connected (${frontendClients.size} total)`);

  ws.on('close', () => {
    frontendClients.delete(ws);
  });

  ws.on('message', async (msg) => {
    try {
      const data = JSON.parse(msg);

      if (data.action === 'subscribe') {
        ws._subscriptions = ws._subscriptions || new Set();
        ws._subscriptions.add(`${data.symbol}_${data.timeframe}`);
      }
    } catch (e) {
      console.error('[WS] Message error:', e.message);
    }
  });
});

// Broadcast function for live candle updates to frontend
function broadcastToFrontend(message) {
  const msg = JSON.stringify(message);
  for (const client of frontendClients) {
    if (client.readyState === 1) {
      const key = `${message.symbol}_${message.timeframe}`;
      // Send to all connected clients (or only subscribed ones)
      if (!message.symbol || client._subscriptions?.has(key) || !client._subscriptions) {
        client.send(msg);
      }
    }
  }
}

export { broadcastToFrontend };

// Listen for DataService updates (new candle closed) → push to frontend
DataService.onUpdate((symbol, timeframe, candle) => {
  broadcastToFrontend({
    type: 'candle_update',
    symbol,
    timeframe,
    candle,
    isNewCandle: true,
  });
});

// Initialize MT5 client
const mt5 = new MT5Client(
  process.env.MT5_BRIDGE_HOST || 'localhost',
  process.env.MT5_BRIDGE_PORT || 8765
);
MT5Client.instance = mt5;

// Start server
server.listen(PORT, async () => {
  console.log(`\n🏆 PatternX Server running on http://localhost:${PORT}`);
  console.log(`📡 WebSocket endpoint: ws://localhost:${PORT}/ws`);
  console.log(`🔗 MT5 Bridge: ws://${process.env.MT5_BRIDGE_HOST || 'localhost'}:${process.env.MT5_BRIDGE_PORT || 8765}`);

  // Try connecting to MT5 bridge
  const connected = await mt5.connect();
  if (connected) {
    console.log('✅ Connected to MT5 Bridge — live data active');
  } else {
    console.log('⚠️  MT5 Bridge not available — will use saved/Yahoo data');
  }

  // Initialize data service (loads saved data or downloads from Yahoo)
  // This also subscribes to MT5 for live candle updates
  await DataService.initialize();

  console.log('🚀 PatternX ready!\n');
});
