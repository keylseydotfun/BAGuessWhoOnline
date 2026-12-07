import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { WebSocketServer } from 'ws';
import { getRoster, loadRoster } from './roster.js';
import { RoomManager } from './roomManager.js';
import {
  MAX_WS_GLOBAL,
  MAX_WS_PAYLOAD_BYTES,
  MAX_WS_PER_IP,
  getClientIp,
  isWsOriginAllowed,
  parseAllowedOrigins,
  parseTrustProxy,
} from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT) || 3005;
const TRUST_PROXY = parseTrustProxy(process.env.TRUST_PROXY);
const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

const initialRoster = loadRoster();
console.log(
  `[Roster] Loaded ${initialRoster.characters.length} characters (${initialRoster.schools.length} schools).`
);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', TRUST_PROXY);

// Security headers & functional CSP
app.use(
  helmet({
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
    noSniff: true,
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
    },
  })
);

app.use(express.json({ limit: '16kb' }));

// HTTP API rate limiter (120 req/min per IP)
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req, TRUST_PROXY),
  message: { error: 'Too many requests, please try again later.' },
});

app.use('/api', apiLimiter);

const roomManager = new RoomManager();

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

// Serve ONLY the compiled dist/ directory (never server/, data/, scripts/, .env, package.json)
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      dotfiles: 'deny',
      index: 'index.html',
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

// Explicit 404 for unknown API paths, dotfiles, or file-like requests not found in dist/
const FORBIDDEN_PREFIXES = ['/api/', '/server/', '/data/', '/scripts/', '/node_modules/', '/src/'];

app.get('/{*splat}', (req, res) => {
  const reqPath = req.path || '/';
  if (
    reqPath.endsWith('/ws') ||
    FORBIDDEN_PREFIXES.some((prefix) => reqPath.startsWith(prefix)) ||
    path.basename(reqPath).startsWith('.') ||
    /\.[a-zA-Z0-9]{1,8}$/.test(reqPath)
  ) {
    return res.status(404).json({ error: 'Not found' });
  }

  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  return res.status(404).json({ error: 'Frontend build not found.' });
});

// Global Express error handler — never leak stack traces
app.use((err, _req, res, _next) => {
  if (err && (err.type === 'entity.too.large' || err instanceof SyntaxError)) {
    return res.status(400).json({ error: 'Invalid or oversized request payload' });
  }
  return res.status(500).json({ error: 'Internal server error' });
});

const server = http.createServer(app);
// Anti-Slowloris HTTP timeouts
server.headersTimeout = 15_000;
server.requestTimeout = 30_000;
server.keepAliveTimeout = 10_000;

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_WS_PAYLOAD_BYTES,
});

/** @type {Map<string, number>} */
const wsConnectionsByIp = new Map();

function rejectUpgrade(socket, statusLine) {
  try {
    socket.write(`${statusLine}\r\nConnection: close\r\n\r\n`);
  } catch {
    // ignore
  }
  socket.destroy();
}

server.on('upgrade', (request, socket, head) => {
  socket.on('error', () => {});

  let urlObj;
  try {
    urlObj = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  } catch {
    return rejectUpgrade(socket, 'HTTP/1.1 400 Bad Request');
  }

  if (urlObj.pathname !== '/ws' && !urlObj.pathname.endsWith('/ws')) {
    return rejectUpgrade(socket, 'HTTP/1.1 404 Not Found');
  }

  // CSWSH protection: validate Origin
  if (!isWsOriginAllowed(request, ALLOWED_ORIGINS, TRUST_PROXY)) {
    return rejectUpgrade(socket, 'HTTP/1.1 403 Forbidden');
  }

  // Connection caps (global + per-IP)
  if (wss.clients.size >= MAX_WS_GLOBAL) {
    return rejectUpgrade(socket, 'HTTP/1.1 503 Service Unavailable');
  }

  const clientIp = getClientIp(request, TRUST_PROXY);
  const currentForIp = wsConnectionsByIp.get(clientIp) || 0;
  if (currentForIp >= MAX_WS_PER_IP) {
    return rejectUpgrade(socket, 'HTTP/1.1 429 Too Many Requests');
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    ws._clientIp = clientIp;
    wsConnectionsByIp.set(clientIp, currentForIp + 1);
    wss.emit('connection', ws, request);
  });
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws._invalidCount = 0;
  ws._rateViolations = 0;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('error', () => {
    // Prevent unhandled ws errors (e.g. oversized payload rejection) from crashing server
  });

  ws.on('message', (data) => {
    roomManager.handleMessage(ws, data);
  });

  ws.on('close', () => {
    const ip = ws._clientIp;
    if (ip) {
      const count = wsConnectionsByIp.get(ip) || 0;
      if (count <= 1) {
        wsConnectionsByIp.delete(ip);
      } else {
        wsConnectionsByIp.set(ip, count - 1);
      }
    }
    roomManager.handleDisconnect(ws);
  });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err?.message || err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection:', reason);
});

server.listen(PORT, () => {
  console.log(
    `[Server] Blue Archive Guess Who listening on http://localhost:${PORT} (trustProxy=${TRUST_PROXY})`
  );
});
