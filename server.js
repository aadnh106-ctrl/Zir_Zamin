/* Local dev runner (uses the same handler as Vercel serverless). */
'use strict';

try { require('node:fs'); } catch {}

const http = require('node:http');
const { handler } = require('./lib/server-core');

const PORT = Number(process.env.PORT || 8080);
const server = http.createServer((req, res) => {
  Promise.resolve(handler(req, res)).catch((err) => {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Internal server error' }));
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Zir Zamin local server: http://127.0.0.1:${PORT}`);
  console.log('API uses Neon Postgres via DATABASE_URL. Configure .env before using API routes.');
});
