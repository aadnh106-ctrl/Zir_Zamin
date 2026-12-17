# Zir Zamin (زیر زمین)

Persian horror browser game with a Vercel Serverless API, Neon Postgres persistence, and Vercel Blob for skin uploads.

## Stack
- Frontend: static HTML/CSS/JS + Three.js (served as static assets)
- API: Vercel Serverless Function (`api/index.js`)
- Database: Neon Postgres (`@neondatabase/serverless`)
- File storage: Vercel Blob (skin images)
- Local dev: Node.js server (`server.js`)

## Project structure
- `index.html`, `css/`, `js/`, `pics/` - frontend/static assets
- `api/index.js` - Vercel serverless entrypoint
- `lib/` - backend modules (env, db, auth, store, security, blob, handler)
- `db/schema.sql` - Postgres schema
- `db/migrate.mjs` - schema migration runner
- `db/migrate-json-to-neon.mjs` - imports legacy JSON data from `data/`
- `db/migrate-pics-to-blob.mjs` - uploads existing `pics/` skin images to Vercel Blob and updates DB
- `data/` - legacy JSON data (migration source only)
- `server.js` - local dev server (not used in Vercel production)

## Environment variables
Copy `.env.example` to `.env` for local dev, and configure the same variables in Vercel Project Settings.

Required:
- `DATABASE_URL` - Neon Postgres connection string
- `OWNER_USER` - initial owner username (used only when owner account does not exist)
- `OWNER_PASS` - initial owner password (used only when owner account does not exist)

Required for skin uploads:
- `BLOB_READ_WRITE_TOKEN` - Vercel Blob read/write token

Optional:
- `SESSION_TTL_DAYS` (default `30`)
- `SESSION_COOKIE_NAME` (default `zz_session`)
- `CORS_ORIGINS` - comma-separated allowed origins; leave empty for same-origin deployment
- `APP_BASE_URL`
- `NODE_ENV`

## Local development
1. Install dependencies: `npm install`
2. Create `.env` from `.env.example` and set `DATABASE_URL`, `OWNER_USER`, `OWNER_PASS`.
3. Run DB schema migration: `npm run db:migrate`
4. (Optional, one-time) import legacy JSON data: `npm run db:import-json`
5. (Optional) upload existing skin images to Vercel Blob (requires `BLOB_READ_WRITE_TOKEN`): `node --env-file=.env db/migrate-pics-to-blob.mjs`
6. Start local server: `npm run dev`
7. Open `http://127.0.0.1:8080`

## Vercel deployment
1. Create/connect the project in Vercel from the GitHub repo (`main` branch).
2. In Vercel Project Settings > Environment Variables, set:
   - `DATABASE_URL`
   - `OWNER_USER`
   - `OWNER_PASS`
   - `BLOB_READ_WRITE_TOKEN` (for skin uploads)
   - optional vars from `.env.example`
3. Create a Neon Postgres database and copy its connection string to `DATABASE_URL`.
4. Run migrations against the production DB (from your machine or CI):
   - `npm run db:migrate`
   - `npm run db:import-json` (only if importing legacy data)
   - `node --env-file=.env db/migrate-pics-to-blob.mjs` (only if migrating existing skins)
5. Deploy (push to `main` or deploy from Vercel dashboard).
6. Verify:
   - `GET /api/health` returns `{ ok: true, status: "healthy" }`
   - `GET /api/status` returns API status
   - Owner login works
   - Game save/load works

## Vercel configuration
`vercel.json` routes `/api/*` to `api/index.js` (serverless function). Static files are served by Vercel from the repository root.

## API notes
- Auth supports secure HttpOnly cookie session (preferred) and Bearer token fallback (legacy frontend compatibility).
- Session tokens are random and only SHA-256 hashes are stored in the database.
- Passwords are hashed with `scrypt` (existing legacy hashes are preserved).
- State-changing requests are rate-limited (best-effort per instance + DB-backed login brute-force protection).
- Owner endpoints require an authenticated owner session.

## Data migration / backup
- Legacy source files: `data/*.json`
- Export backup (owner-authenticated): `GET /api/owner/export`
- DB backup/restore: use Neon/Postgres backup tools (`pg_dump` / Neon snapshots).

## Security notes
- Do not commit `.env` or secrets.
- Set a strong `OWNER_PASS` before first production login.
- Configure `CORS_ORIGINS` if you serve frontend from a different origin.
- Login brute-force protection is enabled (DB-backed). General rate limits are best-effort in serverless memory.
- For production-grade global rate limiting, add Upstash/Vercel KV (not required for basic operation).

## Limitations
- In-memory rate limiting is per warm serverless instance (DB login throttling is persistent).
- Chat is polling/REST-based (no realtime websocket transport).
- Existing local JSON files are legacy migration sources; runtime persistence is Postgres only.
- Live Neon DB and Vercel Blob integration tests require real credentials/environment (not executed in this local audit).
