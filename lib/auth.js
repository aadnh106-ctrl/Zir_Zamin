'use strict';

const crypto = require('node:crypto');
const cookie = require('cookie');
const { env } = require('./env');

const SESSION_TTL_MS = env.SESSION_TTL_DAYS * 24 * 3600 * 1000;

function hashPass(pass, salt) {
  return crypto.scryptSync(String(pass), salt, 64).toString('hex');
}
function makeSalt() { return crypto.randomBytes(16).toString('hex'); }
function safeEqualHex(a, b) {
  try {
    const ba = Buffer.from(String(a || ''), 'hex');
    const bb = Buffer.from(String(b || ''), 'hex');
    if (ba.length !== bb.length || ba.length === 0) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch { return false; }
}
function verifyPassword(pass, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  const actual = hashPass(pass, salt);
  return safeEqualHex(actual, expectedHash);
}

function makeSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}
function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  try { return cookie.parse(header || ''); } catch { return {}; }
}

function getSessionToken(req) {
  // Cookie first (preferred)
  const cookies = parseCookies(req);
  const c = cookies[env.SESSION_COOKIE_NAME];
  if (c && typeof c === 'string' && c.length >= 20) return c.trim();
  // Bearer fallback (legacy frontend compatibility)
  const h = req.headers.authorization || req.headers.Authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(String(h));
  if (m && m[1]) return m[1].trim();
  return null;
}

function makeSessionCookie(token, { maxAgeMs = SESSION_TTL_MS, clear = false } = {}) {
  const secure = env.IS_PROD; // Secure on HTTPS (Vercel). Local http dev works without.
  return cookie.serialize(env.SESSION_COOKIE_NAME, clear ? '' : token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: clear ? 0 : Math.floor(maxAgeMs / 1000),
  });
}

function csrfSafeMethod(method) {
  return ['GET', 'HEAD', 'OPTIONS'].includes(String(method || 'GET').toUpperCase());
}

function sanitizeUserAgent(req) {
  return String(req.headers['user-agent'] || '').slice(0, 300);
}
function getClientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xf) ? xf[0] : (xf || req.socket?.remoteAddress || '');
  return String(raw).split(',')[0].trim().slice(0, 80) || null;
}

module.exports = {
  SESSION_TTL_MS,
  hashPass,
  makeSalt,
  safeEqualHex,
  verifyPassword,
  makeSessionToken,
  hashSessionToken,
  parseCookies,
  getSessionToken,
  makeSessionCookie,
  csrfSafeMethod,
  sanitizeUserAgent,
  getClientIp,
};
