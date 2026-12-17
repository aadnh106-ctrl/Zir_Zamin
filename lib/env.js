'use strict';

const IS_VERCEL = !!process.env.VERCEL;
const IS_PROD = process.env.NODE_ENV === 'production' || IS_VERCEL;

function required(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

function optional(name, fallback = '') {
  const v = process.env[name];
  return (v === undefined || v === '') ? fallback : v;
}

function csv(name) {
  return optional(name, '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

const env = {
  IS_VERCEL,
  IS_PROD,
  NODE_ENV: optional('NODE_ENV', IS_VERCEL ? 'production' : 'development'),
  DATABASE_URL: optional('DATABASE_URL', ''),
  BLOB_READ_WRITE_TOKEN: optional('BLOB_READ_WRITE_TOKEN', ''),
  // Owner bootstrap (used only when no owner exists in DB)
  OWNER_USER: optional('OWNER_USER', '').toLowerCase().trim(),
  OWNER_PASS: optional('OWNER_PASS', ''),
  // Auth/session
  SESSION_TTL_DAYS: Math.max(1, Number(optional('SESSION_TTL_DAYS', '30')) || 30),
  SESSION_COOKIE_NAME: optional('SESSION_COOKIE_NAME', 'zz_session'),
  // CORS
  CORS_ORIGINS: csv('CORS_ORIGINS'), // e.g. https://zir-zamin.vercel.app,https://example.com
  // Rate limiting (best-effort; DB-backed for login)
  RATE_LIMIT_WINDOW_MS: Math.max(1000, Number(optional('RATE_LIMIT_WINDOW_MS', '60000')) || 60000),
  // App
  APP_BASE_URL: optional('APP_BASE_URL', ''),
};

function assertDatabase() {
  if (!env.DATABASE_URL) {
    const err = new Error('DATABASE_URL is required. Configure a Neon Postgres connection string.');
    err.status = 503;
    throw err;
  }
}

module.exports = { env, required, optional, assertDatabase };
