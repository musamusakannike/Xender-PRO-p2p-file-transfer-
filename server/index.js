// server/index.js
// Minimal WebSocket signaling server with local IP autodetect for LAN usage.
const os = require('os');
const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

const PORT = 8080;

function getLocalIPv4() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

const LOCAL_IP = getLocalIPv4();

const wss = new WebSocket.Server({ port: PORT });

// rooms => map roomId => Set of sockets
const rooms = new Map();

wss.on('connection', (ws) => {
  ws.id = uuidv4();
  ws.on('message', (raw) => {
    let msg = null;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    const { type, room, payload } = msg;
    if (!type) return;

    if (type === 'join') {
      if (!room) return;
      if (!rooms.has(room)) rooms.set(room, new Set());
      rooms.get(room).add(ws);
      ws.room = room;
      // notify how many peers
      broadcast(room, { type: 'peers', payload: { count: rooms.get(room).size } });
      return;
    }

    // forward message to other peers in same room
    if (room && rooms.has(room)) {
      for (const peer of rooms.get(room)) {
        if (peer !== ws && peer.readyState === WebSocket.OPEN) {
          peer.send(JSON.stringify({ type, payload }));
        }
      }
    }
  });

  ws.on('close', () => {
    if (!ws.room) return;
    const set = rooms.get(ws.room);
    if (!set) return;
    set.delete(ws);
    if (set.size === 0) rooms.delete(ws.room);
    else broadcast(ws.room, { type: 'peers', payload: { count: set.size } });
  });
});

function broadcast(room, msg) {
  const set = rooms.get(room);
  if (!set) return;
  const raw = JSON.stringify(msg);
  for (const s of set) if (s.readyState === WebSocket.OPEN) s.send(raw);
}

console.log(`Signaling server running on ws://${LOCAL_IP}:${PORT}`);
console.log('If you are on the same LAN, other devices can connect to this address.');
