"""
MT5 Bridge — WebSocket server that connects to MetaTrader 5 terminal
and streams live OHLCV data + provides historical data to the Node.js backend.

Requirements:
    pip install MetaTrader5 websockets asyncio json

Usage:
    1. Make sure MT5 terminal is running and logged into your account
    2. Run: python mt5bridge/bridge.py
    3. The Node.js backend will connect automatically on ws://localhost:8765
"""

import asyncio
import json
import logging
from datetime import datetime, timedelta
from typing import Dict, Set

try:
    import MetaTrader5 as mt5
    MT5_AVAILABLE = True
except ImportError:
    MT5_AVAILABLE = False
    print("WARNING: MetaTrader5 package not installed. Install with: pip install MetaTrader5")

try:
    import websockets
except ImportError:
    print("ERROR: websockets package not installed. Install with: pip install websockets")
    exit(1)

logging.basicConfig(level=logging.INFO, format='%(asctime)s [MT5Bridge] %(message)s')
logger = logging.getLogger(__name__)

# MT5 symbol mapping
SYMBOL_MAP = {
    'XAUUSD': ['XAUUSD', 'GOLD', 'XAUUSDm', 'Gold'],
    'BTCUSD': ['BTCUSD', 'BTCUSDm', 'BTCUSD.', 'Bitcoin']
}

# MT5 timeframe mapping
TIMEFRAME_MAP = {
    '1m': mt5.TIMEFRAME_M1 if MT5_AVAILABLE else 1,
    '5m': mt5.TIMEFRAME_M5 if MT5_AVAILABLE else 5,
    '15m': mt5.TIMEFRAME_M15 if MT5_AVAILABLE else 15,
    '30m': mt5.TIMEFRAME_M30 if MT5_AVAILABLE else 30,
    '1h': mt5.TIMEFRAME_H1 if MT5_AVAILABLE else 16385,
    '4h': mt5.TIMEFRAME_H4 if MT5_AVAILABLE else 16388,
    '1d': mt5.TIMEFRAME_D1 if MT5_AVAILABLE else 16408,
    '1w': mt5.TIMEFRAME_W1 if MT5_AVAILABLE else 32769,
}


class MT5Bridge:
    def __init__(self):
        self.connected = False
        self.clients: Set = set()
        self.subscriptions: Dict[str, Set] = {}  # "XAUUSD_1h" -> set of clients
        self.live_tasks: Dict[str, asyncio.Task] = {}

    def initialize(self):
        """Initialize MT5 connection."""
        if not MT5_AVAILABLE:
            logger.error("MetaTrader5 package not available")
            return False

        if not mt5.initialize():
            logger.error(f"MT5 initialize failed: {mt5.last_error()}")
            return False

        info = mt5.terminal_info()
        if info:
            logger.info(f"Connected to MT5: {info.name}, Build {info.build}")
            logger.info(f"Account: {mt5.account_info().login} @ {mt5.account_info().server}")
        
        self.connected = True
        return True

    def resolve_symbol(self, symbol: str) -> str:
        """Resolve symbol name to what's available on this broker."""
        candidates = SYMBOL_MAP.get(symbol, [symbol])
        for candidate in candidates:
            info = mt5.symbol_info(candidate)
            if info is not None:
                # Make sure it's visible in Market Watch
                mt5.symbol_select(candidate, True)
                return candidate
        logger.warning(f"Could not resolve symbol: {symbol}")
        return symbol

    def get_historical_data(self, symbol: str, timeframe: str, bars: int = 5000):
        """Fetch historical OHLCV bars from MT5."""
        if not self.connected:
            return None

        mt5_symbol = self.resolve_symbol(symbol)
        mt5_tf = TIMEFRAME_MAP.get(timeframe, mt5.TIMEFRAME_H1)

        rates = mt5.copy_rates_from_pos(mt5_symbol, mt5_tf, 0, bars)
        if rates is None or len(rates) == 0:
            logger.warning(f"No data for {mt5_symbol} {timeframe}")
            return None

        candles = []
        for rate in rates:
            candles.append({
                'time': int(rate['time']),
                'open': float(rate['open']),
                'high': float(rate['high']),
                'low': float(rate['low']),
                'close': float(rate['close']),
                'volume': float(rate['real_volume'] if rate['real_volume'] > 0 else rate['tick_volume']),
            })

        logger.info(f"Fetched {len(candles)} bars for {mt5_symbol} {timeframe}")
        return candles

    def get_latest_tick(self, symbol: str):
        """Get the latest tick for a symbol."""
        if not self.connected:
            return None

        mt5_symbol = self.resolve_symbol(symbol)
        tick = mt5.symbol_info_tick(mt5_symbol)
        if tick is None:
            return None

        return {
            'time': int(tick.time),
            'bid': float(tick.bid),
            'ask': float(tick.ask),
            'last': float(tick.last),
            'volume': float(tick.volume),
        }

    async def stream_live_candles(self, symbol: str, timeframe: str, ws):
        """Stream live candle updates for a symbol/timeframe pair."""
        mt5_symbol = self.resolve_symbol(symbol)
        mt5_tf = TIMEFRAME_MAP.get(timeframe, mt5.TIMEFRAME_H1)
        key = f"{symbol}_{timeframe}"
        last_candle_time = 0

        logger.info(f"Starting live stream: {key}")

        while ws in self.subscriptions.get(key, set()):
            try:
                rates = mt5.copy_rates_from_pos(mt5_symbol, mt5_tf, 0, 2)
                if rates is not None and len(rates) > 0:
                    current = rates[-1]
                    candle = {
                        'time': int(current['time']),
                        'open': float(current['open']),
                        'high': float(current['high']),
                        'low': float(current['low']),
                        'close': float(current['close']),
                        'volume': float(current['real_volume'] if current['real_volume'] > 0 else current['tick_volume']),
                    }

                    is_new = candle['time'] != last_candle_time
                    last_candle_time = candle['time']

                    msg = json.dumps({
                        'type': 'candle_update',
                        'symbol': symbol,
                        'timeframe': timeframe,
                        'candle': candle,
                        'isNewCandle': is_new,
                    })

                    # Send to all subscribers
                    subscribers = self.subscriptions.get(key, set())
                    for client in list(subscribers):
                        try:
                            await client.send(msg)
                        except:
                            subscribers.discard(client)

                # Poll interval based on timeframe
                intervals = {'1m': 1, '5m': 2, '15m': 5, '30m': 10, '1h': 15, '4h': 30, '1d': 60}
                await asyncio.sleep(intervals.get(timeframe, 5))

            except Exception as e:
                logger.error(f"Stream error for {key}: {e}")
                await asyncio.sleep(5)

    async def handle_client(self, websocket, path=None):
        """Handle a WebSocket client connection."""
        self.clients.add(websocket)
        client_id = id(websocket)
        logger.info(f"Client connected: {client_id}")

        try:
            async for message in websocket:
                try:
                    data = json.loads(message)
                    action = data.get('action')

                    if action == 'get_historical':
                        symbol = data.get('symbol', 'XAUUSD')
                        timeframe = data.get('timeframe', '1h')
                        bars = data.get('bars', 5000)

                        candles = self.get_historical_data(symbol, timeframe, bars)
                        response = {
                            'type': 'historical_data',
                            'symbol': symbol,
                            'timeframe': timeframe,
                            'data': candles or [],
                            'source': 'mt5',
                        }
                        await websocket.send(json.dumps(response))

                    elif action == 'subscribe':
                        symbol = data.get('symbol', 'XAUUSD')
                        timeframe = data.get('timeframe', '1h')
                        key = f"{symbol}_{timeframe}"

                        if key not in self.subscriptions:
                            self.subscriptions[key] = set()
                        self.subscriptions[key].add(websocket)

                        # Start streaming if not already
                        if key not in self.live_tasks or self.live_tasks[key].done():
                            self.live_tasks[key] = asyncio.create_task(
                                self.stream_live_candles(symbol, timeframe, websocket)
                            )

                        await websocket.send(json.dumps({
                            'type': 'subscribed',
                            'symbol': symbol,
                            'timeframe': timeframe,
                        }))

                    elif action == 'unsubscribe':
                        symbol = data.get('symbol', 'XAUUSD')
                        timeframe = data.get('timeframe', '1h')
                        key = f"{symbol}_{timeframe}"
                        if key in self.subscriptions:
                            self.subscriptions[key].discard(websocket)

                    elif action == 'get_tick':
                        symbol = data.get('symbol', 'XAUUSD')
                        tick = self.get_latest_tick(symbol)
                        await websocket.send(json.dumps({
                            'type': 'tick',
                            'symbol': symbol,
                            'data': tick,
                        }))

                    elif action == 'ping':
                        await websocket.send(json.dumps({'type': 'pong', 'mt5_connected': self.connected}))

                except json.JSONDecodeError:
                    await websocket.send(json.dumps({'type': 'error', 'message': 'Invalid JSON'}))
                except Exception as e:
                    await websocket.send(json.dumps({'type': 'error', 'message': str(e)}))

        except websockets.exceptions.ConnectionClosed:
            pass
        finally:
            self.clients.discard(websocket)
            # Clean up subscriptions
            for key in self.subscriptions:
                self.subscriptions[key].discard(websocket)
            logger.info(f"Client disconnected: {client_id}")

    def shutdown(self):
        """Clean shutdown."""
        if MT5_AVAILABLE and self.connected:
            mt5.shutdown()
            logger.info("MT5 connection closed")


async def main():
    bridge = MT5Bridge()

    # Try to connect to MT5
    if MT5_AVAILABLE:
        if bridge.initialize():
            logger.info("MT5 bridge initialized successfully")
        else:
            logger.warning("MT5 not available — bridge will run in offline mode")
    else:
        logger.warning("MetaTrader5 package not installed — running in offline mode")

    host = "localhost"
    port = 8765

    logger.info(f"Starting WebSocket server on ws://{host}:{port}")

    try:
        async with websockets.serve(bridge.handle_client, host, port):
            logger.info(f"MT5 Bridge running on ws://{host}:{port}")
            await asyncio.Future()  # Run forever
    except KeyboardInterrupt:
        pass
    finally:
        bridge.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
