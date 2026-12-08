import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BOARD, DRINKS } from './board.js';
import { createRoom, addPlayer, removePlayer, startGame, act, publicState, PAWNS } from './game.js';

const PORT = process.env.PORT || 3000;
const ROOM_TTL_MS = 12 * 60 * 60 * 1000; // une partie inactive est supprimée après 12 h
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const server = createServer(app);
const io = new Server(server);

app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.size }));
app.get('/api/board', (_req, res) => res.json({ board: BOARD, drinks: DRINKS, pawns: PAWNS }));
app.use(express.static(path.join(__dirname, '..', 'public')));

/** @type {Map<string, ReturnType<typeof createRoom>>} */
const rooms = new Map();

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function broadcast(room) {
  room.updatedAt = Date.now();
  io.to(room.code).emit('state', publicState(room));
}

const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(id);

io.on('connection', (socket) => {
  let session = null; // { code, playerId }

  function join(room, { playerId, name, emoji }, cb) {
    const res = addPlayer(room, { id: playerId, name, emoji });
    if (res.error) return cb?.({ error: res.error });
    session = { code: room.code, playerId };
    socket.data.playerId = playerId;
    socket.join(room.code);
    cb?.({ ok: true, code: room.code });
    broadcast(room);
  }

  socket.on('create', (data = {}, cb) => {
    if (!validId(data.playerId)) return cb?.({ error: 'Identifiant invalide.' });
    const room = createRoom(newCode(), data.playerId);
    rooms.set(room.code, room);
    join(room, data, (res) => {
      if (res.error) rooms.delete(room.code);
      cb?.(res);
    });
  });

  socket.on('join', (data = {}, cb) => {
    if (!validId(data.playerId)) return cb?.({ error: 'Identifiant invalide.' });
    const room = rooms.get(String(data.code || '').toUpperCase().trim());
    if (!room) return cb?.({ error: 'Partie introuvable. Vérifie le code.' });
    join(room, data, cb);
  });

  socket.on('leave', () => {
    if (!session) return;
    const room = rooms.get(session.code);
    if (room) {
      removePlayer(room, session.playerId);
      socket.leave(room.code);
      if (!room.players.length) rooms.delete(room.code);
      else broadcast(room);
    }
    session = null;
  });

  socket.on('start', (cb) => {
    const room = session && rooms.get(session.code);
    if (!room) return cb?.({ error: 'Partie introuvable.' });
    const res = startGame(room, session.playerId);
    if (res.error) return cb?.(res);
    cb?.({ ok: true });
    broadcast(room);
  });

  socket.on('action', (action, cb) => {
    const room = session && rooms.get(session.code);
    if (!room) return cb?.({ error: 'Partie introuvable.' });
    const res = act(room, session.playerId, String(action));
    if (res.error) return cb?.(res);
    cb?.({ ok: true });
    broadcast(room);
  });

  socket.on('disconnect', () => {
    if (!session) return;
    const room = rooms.get(session.code);
    if (!room) return;
    const p = room.players.find((x) => x.id === session.playerId);
    if (!p) return;
    const stillHere = [...(io.sockets.adapter.rooms.get(room.code) || [])]
      .some((sid) => io.sockets.sockets.get(sid)?.data?.playerId === p.id);
    if (!stillHere) {
      p.connected = false;
      broadcast(room);
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) if (now - room.updatedAt > ROOM_TTL_MS) rooms.delete(code);
}, 10 * 60 * 1000).unref();

server.listen(PORT, () => console.log(`Drunkopoly en ligne sur http://localhost:${PORT}`));
