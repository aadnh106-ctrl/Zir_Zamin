'use strict';

const { neon, neonConfig, Pool } = require('@neondatabase/serverless');
const { env, assertDatabase } = require('./env');

// Neon serverless: use fetch-based HTTP for single queries; Pool for transactions.
// In Node runtimes without global WebSocket, neonConfig.webSocketConstructor may be needed.
// Node 20+ on Vercel provides fetch; Pool uses WebSockets. We try to use global WebSocket.
if (typeof WebSocket === 'undefined') {
  try { neonConfig.webSocketConstructor = require('ws'); } catch (e) { /* Pool may not work; HTTP still will */ }
}

let _sql = null;
let _pool = null;

function getSql() {
  assertDatabase();
  if (!_sql) _sql = neon(env.DATABASE_URL);
  return _sql;
}

function getPool() {
  assertDatabase();
  if (!_pool) {
    _pool = new Pool({ connectionString: env.DATABASE_URL, max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
    _pool.on('error', (err) => console.error('[db] pool error', err.message));
  }
  return _pool;
}

async function query(text, params = []) {
  const pool = getPool();
  const res = await pool.query(text, params);
  return res;
}

async function sql(strings, ...values) {
  // tagged template helper for convenience: sql`SELECT ... ${x}`
  const text = strings.reduce((acc, s, i) => acc + s + (i < values.length ? `$${i + 1}` : ''), '');
  return query(text, values);
}

async function withTransaction(fn) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (e) { /* ignore */ }
    throw err;
  } finally {
    client.release();
  }
}

// Simple health check
async function healthCheck() {
  const r = await query('SELECT 1 AS ok');
  return r.rows[0] && r.rows[0].ok === 1;
}

module.exports = { getSql, getPool, query, sql, withTransaction, healthCheck };
