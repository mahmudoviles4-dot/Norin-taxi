import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface PlayerState {
  id: string;
  name: string;
  carId: string;
  paintId: string;
  plateRegion: string;
  plateSeries: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  isWalking: boolean;
  crouching: boolean;
  headlights: boolean;
  braking: boolean;
  doorOpen: boolean;
  updatedAt: number;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  time: string;
}

interface Room {
  code: string;
  createdAt: number;
  clients: Map<WebSocket, PlayerState>;
  chat: ChatMessage[];
}

const rooms = new Map<string, Room>();

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? makeRoomCode() : code;
}

function nowClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function cleanStr(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().replace(/[<>]/g, '').slice(0, maxLen) || fallback;
}

function safeNum(val: unknown, fallback = 0, min = -1000, max = 1000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function broadcast(room: Room, payload: Record<string, unknown>, exclude?: WebSocket): void {
  const raw = JSON.stringify(payload);
  for (const ws of room.clients.keys()) {
    if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function leaveCurrentRoom(ws: WebSocket, meta: { roomCode: string | null; playerId: string }): void {
  if (!meta.roomCode) return;
  const room = rooms.get(meta.roomCode);
  if (!room) {
    meta.roomCode = null;
    return;
  }
  const removed = room.clients.get(ws);
  room.clients.delete(ws);
  if (removed) {
    broadcast(room, { type: 'player_left', id: removed.id, name: removed.name });
  }
  if (room.clients.size === 0) {
    rooms.delete(meta.roomCode);
  }
  meta.roomCode = null;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .map((r) => ({
        code: r.code,
        players: r.clients.size,
      }))
      .slice(0, 20);
    res.json({ rooms: list, totalPlayers: list.reduce((sum, r) => sum + r.players, 0) });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
    const meta: { roomCode: string | null; playerId: string } = { roomCode: null, playerId };

    ws.send(JSON.stringify({ type: 'welcome', id: playerId }));

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        return;
      }

      if (type === 'create_room' || type === 'join_room') {
        leaveCurrentRoom(ws, meta);

        let room: Room | undefined;
        if (type === 'create_room') {
          const code = makeRoomCode();
          room = { code, createdAt: Date.now(), clients: new Map(), chat: [] };
          rooms.set(code, room);
        } else {
          const code = cleanStr(msg.code, '', 8).toUpperCase();
          room = rooms.get(code);
          if (!room) {
            ws.send(JSON.stringify({ type: 'error', message: `Room "${code}" not found.` }));
            return;
          }
          if (room.clients.size >= 16) {
            ws.send(JSON.stringify({ type: 'error', message: `Room "${code}" is full (16 max).` }));
            return;
          }
        }

        const pRaw = (msg.player || {}) as Record<string, unknown>;
        const player: PlayerState = {
          id: playerId,
          name: cleanStr(pRaw.name, 'Driver', 18),
          carId: cleanStr(pRaw.carId, 'nexia2', 16),
          paintId: cleanStr(pRaw.paintId, 'white', 16),
          plateRegion: cleanStr(pRaw.plateRegion, '50', 2),
          plateSeries: cleanStr(pRaw.plateSeries, 'N 701 AA', 10),
          x: safeNum(pRaw.x, 342),
          y: safeNum(pRaw.y, 0, -5, 50),
          z: safeNum(pRaw.z, -50),
          yaw: safeNum(pRaw.yaw, 1.57, -20, 20),
          speed: safeNum(pRaw.speed, 0, -50, 120),
          steer: safeNum(pRaw.steer, 0, -1, 1),
          isWalking: Boolean(pRaw.isWalking),
          crouching: Boolean(pRaw.crouching),
          headlights: Boolean(pRaw.headlights),
          braking: Boolean(pRaw.braking),
          doorOpen: Boolean(pRaw.doorOpen),
          updatedAt: Date.now(),
        };

        meta.roomCode = room.code;
        room.clients.set(ws, player);

        const existingPlayers = Array.from(room.clients.values()).filter((p) => p.id !== playerId);
        ws.send(
          JSON.stringify({
            type: 'room_joined',
            code: room.code,
            selfId: playerId,
            players: existingPlayers,
            chat: room.chat.slice(-40),
          })
        );

        broadcast(room, { type: 'player_joined', player }, ws);
        return;
      }

      if (type === 'leave_room') {
        leaveCurrentRoom(ws, meta);
        ws.send(JSON.stringify({ type: 'room_left' }));
        return;
      }

      if (type === 'state' && meta.roomCode) {
        const room = rooms.get(meta.roomCode);
        const cur = room?.clients.get(ws);
        if (!room || !cur) return;

        cur.name = cleanStr(msg.name, cur.name, 18);
        cur.carId = cleanStr(msg.carId, cur.carId, 16);
        cur.paintId = cleanStr(msg.paintId, cur.paintId, 16);
        cur.plateRegion = cleanStr(msg.plateRegion, cur.plateRegion, 2);
        cur.plateSeries = cleanStr(msg.plateSeries, cur.plateSeries, 10);
        cur.x = safeNum(msg.x, cur.x);
        cur.y = safeNum(msg.y, cur.y, -5, 50);
        cur.z = safeNum(msg.z, cur.z);
        cur.yaw = safeNum(msg.yaw, cur.yaw, -20, 20);
        cur.speed = safeNum(msg.speed, cur.speed, -50, 120);
        cur.steer = safeNum(msg.steer, cur.steer, -1, 1);
        cur.isWalking = Boolean(msg.isWalking);
        cur.crouching = Boolean(msg.crouching);
        cur.headlights = Boolean(msg.headlights);
        cur.braking = Boolean(msg.braking);
        cur.doorOpen = Boolean(msg.doorOpen);
        cur.updatedAt = Date.now();

        broadcast(room, { type: 'player_state', player: cur }, ws);
        return;
      }

      if (type === 'chat' && meta.roomCode) {
        const room = rooms.get(meta.roomCode);
        const cur = room?.clients.get(ws);
        if (!room || !cur) return;
        const text = cleanStr(msg.text, '', 140);
        if (!text) return;

        const chatMsg: ChatMessage = {
          id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: cur.id,
          senderName: cur.name,
          text,
          time: nowClock(),
        };
        room.chat.push(chatMsg);
        if (room.chat.length > 60) room.chat.shift();

        broadcast(room, { type: 'chat', message: chatMsg });
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws, meta);
    });

    ws.on('error', () => {
      leaveCurrentRoom(ws, meta);
    });
  });

  // Periodic pruning of dead sockets
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      for (const [ws, p] of room.clients.entries()) {
        if (ws.readyState !== WebSocket.OPEN || now - p.updatedAt > 120_000) {
          room.clients.delete(ws);
          broadcast(room, { type: 'player_left', id: p.id, name: p.name });
        }
      }
      if (room.clients.size === 0) rooms.delete(code);
    }
  }, 20_000);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`O'zbekiston Taxi Simulator running on http://0.0.0.0:${PORT} (WS /ws)`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
