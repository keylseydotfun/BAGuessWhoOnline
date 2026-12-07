/**
 * Central security utilities:
 * - Anti-prototype-pollution JSON parsing & object sanitization
 * - Strict input validators (nickname, chat, roomCode, avatarId, options, character IDs)
 * - Reverse-proxy client IP extraction (TRUST_PROXY)
 * - Cross-Site WebSocket Hijacking (CSWSH) Origin validation
 * - In-memory sliding-window rate limiter
 */

export const MAX_WS_PAYLOAD_BYTES = 16 * 1024; // 16 KiB
export const MAX_WS_PER_IP = Math.max(1, Number(process.env.MAX_WS_PER_IP) || 10);
export const MAX_WS_GLOBAL = Math.max(2, Number(process.env.MAX_WS_GLOBAL) || 200);
export const MAX_ROOMS = Math.max(1, Number(process.env.MAX_ROOMS) || 100);

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
// ASCII control chars + DEL + Unicode BiDi overrides/isolates/direction marks
const CONTROL_AND_BIDI_RE = /[\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g;
const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const TOKEN_RE = /^[a-f0-9]{32}$/;

/**
 * Recursively clones parsed JSON into null-prototype objects while stripping
 * __proto__, constructor, and prototype keys to prevent prototype pollution.
 */
export function stripDangerousKeys(value, depth = 0) {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item, depth + 1));
  }
  const clean = Object.create(null);
  for (const key of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    clean[key] = stripDangerousKeys(value[key], depth + 1);
  }
  return clean;
}

/**
 * Parses a raw WebSocket payload safely (max 16 KiB, JSON only, anti-prototype-pollution).
 */
export function safeJsonParse(raw) {
  try {
    if (typeof raw === 'string') {
      if (Buffer.byteLength(raw, 'utf8') > MAX_WS_PAYLOAD_BYTES) {
        return { ok: false };
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false };
      }
      return { ok: true, data: stripDangerousKeys(parsed) };
    }
    if (Buffer.isBuffer(raw)) {
      if (raw.length > MAX_WS_PAYLOAD_BYTES) {
        return { ok: false };
      }
      const parsed = JSON.parse(raw.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false };
      }
      return { ok: true, data: stripDangerousKeys(parsed) };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export function sanitizeNickname(raw, fallback = 'Sensei') {
  if (typeof raw !== 'string') return fallback;
  const clean = raw
    .replace(CONTROL_AND_BIDI_RE, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  return clean || fallback;
}

export function sanitizeChatMessage(raw) {
  if (typeof raw !== 'string') return null;
  const clean = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(CONTROL_AND_BIDI_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 250);
  return clean || null;
}

export function validateRoomCode(raw) {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return ROOM_CODE_RE.test(code) ? code : null;
}

export function validateToken(raw) {
  if (typeof raw !== 'string') return null;
  const tok = raw.trim().toLowerCase();
  return TOKEN_RE.test(tok) ? tok : null;
}

export function validateAvatarId(raw, validCharacterIds) {
  if (typeof raw !== 'string') return 'schale';
  const clean = raw.trim();
  if (!clean || clean === 'schale') return 'schale';
  return validCharacterIds.has(clean) ? clean : 'schale';
}

export function validateCharacterId(raw, activeSet) {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim();
  return activeSet.has(clean) ? clean : null;
}

export function validateEliminatedIds(raw, activeSet, maxRosterSize) {
  if (!Array.isArray(raw) || raw.length > maxRosterSize) {
    return null;
  }
  const deduped = new Set();
  for (const item of raw) {
    if (typeof item === 'string' && activeSet.has(item)) {
      deduped.add(item);
    }
  }
  return deduped;
}

export function validateOptions(raw) {
  const out = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }

  const includeNpc =
    typeof raw.includeNpc === 'boolean'
      ? raw.includeNpc
      : typeof raw.includeNpcs === 'boolean'
        ? raw.includeNpcs
        : undefined;
  if (includeNpc !== undefined) out.includeNpc = includeNpc;

  const includeJp =
    typeof raw.includeJp === 'boolean'
      ? raw.includeJp
      : typeof raw.includeJpOnly === 'boolean'
        ? raw.includeJpOnly
        : undefined;
  if (includeJp !== undefined) out.includeJp = includeJp;

  const includeCollab =
    typeof raw.includeCollab === 'boolean'
      ? raw.includeCollab
      : typeof raw.includeCollabs === 'boolean'
        ? raw.includeCollabs
        : undefined;
  if (includeCollab !== undefined) out.includeCollab = includeCollab;

  if (raw.secretMode === 'random' || raw.secretMode === 'manual') {
    out.secretMode = raw.secretMode;
  }
  if (raw.guessMode === 'sudden_death' || raw.guessMode === 'until_found') {
    out.guessMode = raw.guessMode;
  }
  return out;
}

export function parseTrustProxy(envVal) {
  if (!envVal) return false;
  const lower = String(envVal).trim().toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false' || lower === '0') return false;
  const n = Number(lower);
  if (Number.isInteger(n) && n > 0) return n;
  return false;
}

function normalizeIp(ip) {
  if (!ip) return 'unknown';
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  return ip;
}

export function getClientIp(req, trustProxy) {
  if (trustProxy) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) {
      return normalizeIp(cfIp.split(',')[0].trim());
    }
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return normalizeIp(xff.split(',')[0].trim());
    }
  }
  return normalizeIp(req.socket?.remoteAddress || 'unknown');
}

export function parseAllowedOrigins(envVal) {
  const set = new Set();
  if (!envVal) return set;
  for (const part of String(envVal).split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      set.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed origin entries
    }
  }
  return set;
}

export function isWsOriginAllowed(req, allowedOrigins, trustProxy) {
  const originHeader = req.headers.origin;
  if (!originHeader) {
    return process.env.REQUIRE_WS_ORIGIN !== 'true';
  }

  let originUrl;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return false;
  }

  if (allowedOrigins.size > 0 && allowedOrigins.has(originUrl.origin)) {
    return true;
  }

  const forwardedHost = trustProxy ? req.headers['x-forwarded-host'] : undefined;
  const rawHost =
    (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0].trim() : '') ||
    req.headers.host ||
    '';

  if (rawHost && originUrl.host.toLowerCase() === rawHost.toLowerCase()) {
    return true;
  }

  // Allow Vite dev server proxy in non-production
  if (
    process.env.NODE_ENV !== 'production' &&
    (originUrl.origin === 'http://localhost:5173' ||
      originUrl.origin === 'http://127.0.0.1:5173')
  ) {
    return true;
  }

  return false;
}

export class SlidingWindowLimiter {
  constructor() {
    /** @type {Map<string, number[]>} */
    this.buckets = new Map();
  }

  consume(key, maxHits, windowMs) {
    const now = Date.now();
    const cutoff = now - windowMs;
    const list = this.buckets.get(key);
    if (!list) {
      this.buckets.set(key, [now]);
      return true;
    }
    const fresh = list.filter((ts) => ts > cutoff);
    if (fresh.length >= maxHits) {
      this.buckets.set(key, fresh);
      return false;
    }
    fresh.push(now);
    this.buckets.set(key, fresh);
    return true;
  }

  count(key, windowMs) {
    const cutoff = Date.now() - windowMs;
    const list = this.buckets.get(key);
    if (!list) return 0;
    const fresh = list.filter((ts) => ts > cutoff);
    if (fresh.length === 0) {
      this.buckets.delete(key);
      return 0;
    }
    this.buckets.set(key, fresh);
    return fresh.length;
  }

  prune(maxWindowMs = 15 * 60 * 1000) {
    const cutoff = Date.now() - maxWindowMs;
    for (const [key, list] of this.buckets.entries()) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
  }
}
