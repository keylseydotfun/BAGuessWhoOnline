import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { getRoster, loadRoster } from './roster.js';
import { RoomManager } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const PORT = Number(process.env.PORT) || 3005;

// Preload roster on startup
const initialRoster = loadRoster();
console.log(
  `[Roster] Chargé : ${initialRoster.characters.length} personnages (${initialRoster.schools.length} écoles).`
);

const app = express();
app.disable('x-powered-by');

// API endpoints (also tolerate subpath prefixes if reverse proxy doesn't strip them)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    rooms: roomManager.rooms.size,
    characters: getRoster().characters.length,
  });
});

app.get('/api/roster', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.json(getRoster());
});

// Static assets & production frontend build
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=604800');
        }
      },
    })
  );
}

if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR, { maxAge: '7d' }));
}

// SPA fallback for production
app.get('/{*splat}', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.endsWith('/ws')) {
    return next();
  }
  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  return res.status(404).send('Build frontend introuvable. Lancez "npm run build".');
});

const server = http.createServer(app);
const roomManager = new RoomManager();
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const urlObj = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (urlObj.pathname === '/ws' || urlObj.pathname.endsWith('/ws')) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (data) => {
    roomManager.handleMessage(ws, data);
  });

  ws.on('close', () => {
    roomManager.handleDisconnect(ws);
  });
});

// WebSocket keepalive heartbeat (prevents Nginx idle proxy timeouts)
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

server.listen(PORT, () => {
  console.log(`[Server] Blue Archive Guess Who prêt sur http://localhost:${PORT}`);
});
