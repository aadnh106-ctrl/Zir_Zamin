'use strict';

const { env } = require('./env');

// --- CORS ---
function resolveOrigin(req) {
  const origin = String(req.headers.origin || '');
  if (!origin) return null;
  if (env.CORS_ORIGINS.length === 0) {
    // Same-origin deployment (Vercel serves frontend+API together) => no CORS needed.
    // For local dev, allow localhost origins.
    if (!env.IS_PROD) {
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;
    }
    return null;
  }
  return env.CORS_ORIGINS.includes(origin) ? origin : null;
}

function corsHeaders(req) {
  const origin = resolveOrigin(req);
  const base = {
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  if (origin) {
    base['Access-Control-Allow-Origin'] = origin;
    base['Access-Control-Allow-Credentials'] = 'true';
  } else if (env.CORS_ORIGINS.length === 0 && !env.IS_PROD) {
    // local dev convenience when no origin restrictions configured
    base['Access-Control-Allow-Origin'] = String(req.headers.origin || '*');
    if (base['Access-Control-Allow-Origin'] !== '*') base['Access-Control-Allow-Credentials'] = 'true';
  }
  return base;
}

function isOriginAllowed(req) {
  const origin = String(req.headers.origin || '');
  if (!origin) return true; // same-origin / non-browser clients
  if (env.CORS_ORIGINS.length === 0) {
    // Default: allow same-host only. In Vercel, browser requests to same deployment have same origin
    // and may omit Origin on some requests; when present, allow if it matches host.
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    try {
      const u = new URL(origin);
      if (host && u.host === host) return true;
    } catch {}
    // local dev
    if (!env.IS_PROD && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
    // If no allowlist configured in prod, reject cross-origin by default.
    return !env.IS_PROD;
  }
  return env.CORS_ORIGINS.includes(origin);
}

// --- Security headers ---
function securityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-site',
  };
}

// --- Best-effort in-memory rate limiter (per warm instance) ---
const buckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1 };
  }
  b.count += 1;
  if (b.count > limit) return { ok: false, remaining: 0, retryAfterMs: b.resetAt - now };
  return { ok: true, remaining: limit - b.count };
}
function rateLimitOrThrow(key, limit, windowMs, message) {
  const r = rateLimit(key, limit, windowMs);
  if (!r.ok) {
    const err = new Error(message || 'درخواست‌های زیادی ارسال شده. کمی بعد دوباره تلاش کنید.');
    err.status = 429;
    err.retryAfterMs = r.retryAfterMs;
    throw err;
  }
}

// Periodic cleanup (best effort)
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
}, 60_000).unref?.();

// --- Validation helpers ---
function cleanName(s) {
  return String(s || '').trim().toLowerCase().replace(/[<>]/g, '').slice(0, 24);
}
function cleanText(s, n = 40) {
  return String(s || '').replace(/[<>]/g, '').trim().slice(0, n);
}
function safeHref(v) {
  const s = cleanText(v, 180);
  if (/^(https?:\/\/|\/|#)/i.test(s)) return s;
  return '';
}
function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function asInt(v, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : def;
}
function clampInt(v, min, max, def = min) {
  const n = asInt(v, def);
  return Math.min(max, Math.max(min, n));
}

module.exports = {
  resolveOrigin,
  corsHeaders,
  isOriginAllowed,
  securityHeaders,
  rateLimit,
  rateLimitOrThrow,
  cleanName,
  cleanText,
  safeHref,
  isPlainObject,
  asInt,
  clampInt,
};
