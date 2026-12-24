import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ROSTER = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/roster.json'), 'utf8'));
const EXPECTED_NO_ALTS = ROSTER.characters.filter((c) => c.enabled !== false && !c.is_alt).length;
const EXPECTED_FULL = ROSTER.characters.filter((c) => c.enabled !== false).length;

const PORT = 3095;
const BASE = `http://127.0.0.1:${PORT}`;
const WS_URL = `ws://127.0.0.1:${PORT}/ws`;
const VALID_ORIGIN = `http://127.0.0.1:${PORT}`;

const serverProc = spawn('node', ['server/index.js'], {
  cwd: ROOT_DIR,
  env: {
    ...process.env,
    PORT: String(PORT),
    NODE_ENV: 'production',
    TRUST_PROXY: 'false',
    MAX_WS_PER_IP: '20',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverOutput = '';
serverProc.stdout.on('data', (d) => (serverOutput += d.toString()));
serverProc.stderr.on('data', (d) => (serverOutput += d.toString()));

function connectWs(origin = VALID_ORIGIN) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL, { headers: origin ? { Origin: origin } : {} });
    const queue = [];
    let waiter = null;

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (waiter) {
        const fn = waiter;
        waiter = null;
        fn(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.on('open', () => {
      resolve({
        ws,
        sendRaw: (str) => ws.send(str),
        send: (obj) => ws.send(JSON.stringify(obj)),
        next: (predicate, timeoutMs = 4000) =>
          new Promise((res, rej) => {
            while (queue.length) {
              const m = queue.shift();
              if (!predicate || predicate(m)) return res(m);
            }
            const timer = setTimeout(
              () => rej(new Error('WS timeout waiting for matching message')),
              timeoutMs
            );
            const loop = (m) => {
              if (!predicate || predicate(m)) {
                clearTimeout(timer);
                res(m);
              } else {
                waiter = loop;
              }
            };
            waiter = loop;
          }),
        waitClose: (timeoutMs = 4000) =>
          new Promise((res, rej) => {
            if (ws.readyState === WebSocket.CLOSED) return res({ code: 1000 });
            const timer = setTimeout(() => rej(new Error('WS close timeout')), timeoutMs);
            ws.once('close', (code) => {
              clearTimeout(timer);
              res({ code });
            });
          }),
        close: () => ws.close(),
      });
    });

    ws.on('unexpected-response', (_req, res) => {
      reject(new Error(`HTTP_${res.statusCode}`));
    });
    ws.on('error', (err) => {
      reject(err);
    });
  });
}

try {
  // Wait for server health
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) break;
    } catch {}
    await delay(150);
  }

  // Test 7 (HTTP): Security headers + forbidden paths blocked
  {
    const res = await fetch(`${BASE}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));

    for (const forbidden of [
      '/server/index.js',
      '/data/roster.json',
      '/package.json',
      '/.env',
      '/scripts/fetch_roster.py',
    ]) {
      const fr = await fetch(`${BASE}${forbidden}`);
      assert.equal(fr.status, 404, `Expected 404 for ${forbidden}, got ${fr.status}`);
    }
    console.log('[PASS] HTTP security headers & static file isolation (dist/ only)');
  }

  // Test 5 (CSWSH): Bad Origin MUST be rejected with HTTP 403
  {
    let rejected = false;
    try {
      await connectWs('https://evil.example');
    } catch (err) {
      if (err.message === 'HTTP_403') rejected = true;
    }
    assert.equal(rejected, true, 'WebSocket with evil Origin should be rejected with 403');
    console.log('[PASS] CSWSH Origin protection rejected https://evil.example (403)');
  }

  // Test 1: WebSocket payload > 48 KiB is rejected without crashing server
  {
    const c = await connectWs();
    const bigPayload = JSON.stringify({ type: 'create_room', name: 'A'.repeat(64 * 1024) });
    c.sendRaw(bigPayload);
    const closed = await c.waitClose();
    assert.ok(closed.code === 1009 || closed.code === 1006, `Expected 1009/1006, got ${closed.code}`);
    const health = await fetch(`${BASE}/api/health`);
    assert.equal(health.status, 200);
    console.log('[PASS] Oversized WS payload (>48 KiB) rejected safely without server crash');
  }

  // Test 2 & 3: Malformed JSON, __proto__ pollution attempt, XSS/control/BiDi sanitization
  {
    const c = await connectWs();
    c.sendRaw('{bad json!!!');
    const errJson = await c.next((m) => m.type === 'error');
    assert.equal(errJson.code, 'INVALID_JSON');

    c.send({
      type: 'create_room',
      name: '<script>alert(1)</script>\x00\u202EHelloWorld1234567890',
      avatarId: 'student_10045', // Hoshino (Swimsuit) alt avatar allowed even when includeAlts is false
    });
    const joined = await c.next((m) => m.type === 'joined');
    const state1 = await c.next((m) => m.type === 'room_state');
    const cleanNick = state1.state.me.name;
    assert.equal(state1.state.me.avatarId, 'student_10045');
    assert.equal(state1.state.options.includeAlts, false);
    const baseCount = state1.state.activeCount;
    assert.equal(
      baseCount,
      EXPECTED_NO_ALTS,
      `Expected ${EXPECTED_NO_ALTS} chars with includeAlts=false, got ${baseCount}`
    );
    assert.ok(!cleanNick.includes('<'));
    assert.ok(!cleanNick.includes('>'));
    assert.ok(!cleanNick.includes('\x00'));
    assert.ok(!cleanNick.includes('\u202E'));
    assert.ok(cleanNick.length <= 20);

    // Toggle includeAlts -> activeCount increases, and disabling includeJp hides JP-only alts/students while keeping global alts (e.g. Kasumi Swimsuit)
    c.send({ type: 'update_options', options: { includeAlts: true } });
    const stateWithAlts = await c.next(
      (m) => m.type === 'room_state' && m.state.options.includeAlts === true
    );
    assert.equal(
      stateWithAlts.state.activeCount,
      EXPECTED_FULL,
      `Expected ${EXPECTED_FULL} active chars with includeAlts=true, got ${stateWithAlts.state.activeCount}`
    );

    c.send({ type: 'update_options', options: { includeJp: false } });
    const stateNoJp = await c.next(
      (m) => m.type === 'room_state' && m.state.options.includeJp === false
    );
    assert.ok(stateNoJp.state.activeCount < stateWithAlts.state.activeCount);
    assert.equal(stateNoJp.state.activeCharacterIds.includes('student_20061'), true);
    assert.equal(stateNoJp.state.activeCharacterIds.includes('student_10156'), false);
    assert.equal(stateNoJp.state.activeCharacterIds.includes('student_20065'), false);

    // Reset back for remaining tests
    c.send({ type: 'update_options', options: { includeAlts: false, includeJp: true } });
    await c.next(
      (m) =>
        m.type === 'room_state' &&
        m.state.options.includeAlts === false &&
        m.state.options.includeJp === true
    );

    // Attempt __proto__ pollution in update_options
    c.sendRaw(
      '{"type":"update_options","options":{"__proto__":{"polluted":true},"includeNpc":false}}'
    );
    const state2 = await c.next(
      (m) => m.type === 'room_state' && m.state.options.includeNpc === false
    );
    assert.equal(({}).polluted, undefined);
    assert.equal(state2.state.options.includeNpc, false);

    // Test 3b & 4a: Chat sanitization + flood rate limit (>5 messages / 6s)
    c.send({ type: 'send_chat', text: 'Hello\x07\u202E<img src=x onerror=alert(1)>' });
    const chatState = await c.next(
      (m) => m.type === 'room_state' && m.state.chat.some((x) => !x.system)
    );
    const lastMsg = chatState.state.chat.filter((x) => !x.system).at(-1);
    assert.ok(!lastMsg.text.includes('\x07'));
    assert.ok(!lastMsg.text.includes('\u202E'));
    assert.ok(lastMsg.text.length <= 250);

    for (let i = 0; i < 4; i++) {
      c.send({ type: 'send_chat', text: `msg ${i}` });
      await c.next((m) => m.type === 'room_state');
    }
    // 6th message within 6s must trigger CHAT_RATE_LIMITED
    c.send({ type: 'send_chat', text: 'msg flood' });
    const chatErr = await c.next((m) => m.type === 'error');
    assert.equal(chatErr.code, 'CHAT_RATE_LIMITED');

    // Test 6: Active match privacy (no opponent secret, eliminatedIds, or token leaked)
    const p2 = await connectWs();
    p2.send({ type: 'join_room', roomCode: joined.roomCode, name: 'SenseiTwo' });
    await p2.next((m) => m.type === 'joined');
    await p2.next((m) => m.type === 'room_state');
    await c.next((m) => m.type === 'room_state' && m.state.opponent !== null);

    c.send({ type: 'toggle_ready' });
    p2.send({ type: 'toggle_ready' });
    await c.next((m) => m.type === 'room_state' && m.state.me.ready && m.state.opponent.ready);
    await p2.next((m) => m.type === 'room_state' && m.state.me.ready && m.state.opponent.ready);

    c.send({ type: 'start_game' });
    const play1 = await c.next((m) => m.type === 'room_state' && m.state.phase === 'playing');
    const play2 = await p2.next((m) => m.type === 'room_state' && m.state.phase === 'playing');

    for (const pkt of [play1, play2]) {
      assert.equal(pkt.state.result, null);
      assert.equal('secretCharacterId' in pkt.state.opponent, false);
      assert.equal('eliminatedIds' in pkt.state.opponent, false);
      assert.equal('token' in pkt.state.opponent, false);
    }

    c.close();
    p2.close();
    console.log('[PASS] Anti-prototype-pollution, XSS/BiDi sanitization, chat rate limit & anti-cheat privacy');
  }

  // Test 4b: join_room brute-force protection (10 failed attempts -> 11th blocked with JOIN_RATE_LIMITED)
  {
    const bf = await connectWs();
    for (let i = 0; i < 10; i++) {
      bf.send({ type: 'join_room', roomCode: `FAKE0${i}`, name: 'Brute' });
      const err = await bf.next((m) => m.type === 'error');
      assert.equal(err.code, 'ROOM_NOT_FOUND');
    }
    bf.send({ type: 'join_room', roomCode: 'FAKE99', name: 'Brute' });
    const blocked = await bf.next((m) => m.type === 'error');
    assert.equal(blocked.code, 'JOIN_RATE_LIMITED');
    bf.close();
    console.log('[PASS] join_room brute-force blocked with JOIN_RATE_LIMITED');
  }

  console.log('\nALL SECURITY TESTS PASSED SUCCESSFULLY!');
} finally {
  serverProc.kill('SIGTERM');
  if (serverOutput.trim()) {
    console.log('--- Server log ---\n' + serverOutput.trim());
  }
}
