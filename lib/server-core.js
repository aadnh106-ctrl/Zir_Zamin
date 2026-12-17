'use strict';

const crypto = require('node:crypto');
const { env } = require('./env');
const { query, withTransaction, healthCheck } = require('./db');
const store = require('./store');
const auth = require('./auth');
const sec = require('./security');
const blobStore = require('./blob-store');

const ROOT = require('node:path').resolve(__dirname, '..');
const IS_VERCEL = !!process.env.VERCEL;

// --- helpers ---
function json(res, code, obj, extraHeaders) {
  const body = JSON.stringify(obj);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...sec.securityHeaders(),
    ...(extraHeaders || {}),
  };
  res.writeHead(code, headers);
  res.end(body);
}
function ok(res, data, extraHeaders) { return json(res, 200, Object.assign({ ok: true }, data || {}), extraHeaders); }
function fail(res, code, msg, extraHeaders) { return json(res, code, { ok: false, error: msg }, extraHeaders); }

async function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') {
    if (!req.body) return {};
    try { return JSON.parse(req.body); } catch { throw Object.assign(new Error('invalid json'), { status: 400 }); }
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 2 * 1024 * 1024) { reject(Object.assign(new Error('body too large'), { status: 413 })); try { req.destroy(); } catch {} return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('invalid json'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function getIp(req) { return auth.getClientIp(req); }
function rateLimitOr429(res, key, limit, windowMs, message) {
  const r = sec.rateLimit(key, limit, windowMs);
  if (!r.ok) {
    fail(res, 429, message || 'درخواست‌های زیادی ارسال شده. کمی بعد دوباره تلاش کنید.', { 'Retry-After': String(Math.ceil((r.retryAfterMs || 1000) / 1000)) });
    return false;
  }
  return true;
}

function requireSameOriginForCookies(req, res) {
  // If request is using cookie auth and is state-changing, enforce origin.
  const method = String(req.method || 'GET').toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;
  const hasCookie = !!(req.headers.cookie && String(req.headers.cookie).includes(env.SESSION_COOKIE_NAME + '='));
  const hasAuthHeader = !!req.headers.authorization;
  if (hasCookie && !hasAuthHeader) {
    if (!sec.isOriginAllowed(req)) { fail(res, 403, 'درخواست از مبدا غیرمجاز ارسال شده.'); return false; }
  }
  return true;
}

// --- owner bootstrap ---
let _ownerBootstrapped = false;
async function ensureOwner() {
  if (_ownerBootstrapped) return;
  const existing = await store.getUserByUsernameLc((env.OWNER_USER || 'owner').toLowerCase());
  if (existing) { _ownerBootstrapped = true; return; }
  const username = (env.OWNER_USER || '').toLowerCase().trim();
  const pass = env.OWNER_PASS || '';
  if (!username || !pass) {
    // No owner configured and no owner exists. Do not create a default.
    console.warn('[auth] No owner account exists and OWNER_USER/OWNER_PASS not set. Owner login unavailable until configured.');
    _ownerBootstrapped = true;
    return;
  }
  const salt = auth.makeSalt();
  const passwordHash = auth.hashPass(pass, salt);
  const record = {
    id: 'owner',
    username,
    salt,
    passwordHash,
    role: 'owner',
    clanId: null,
    trophies: 0, wins: 0, warScore: 0,
    banned: false, bannedAt: null,
    createdAt: Date.now(), updatedAt: Date.now(), lastSeen: Date.now(),
    game: {},
  };
  try {
    await store.createPlayer(record);
    console.log('[auth] Owner account bootstrapped from environment variables.');
  } catch (e) {
    // may already exist due to race
    if (!String(e.message || '').includes('duplicate')) console.error('[auth] owner bootstrap failed', e.message);
  }
  _ownerBootstrapped = true;
}

// --- session/auth ---
async function getSession(req) {
  const token = auth.getSessionToken(req);
  if (!token) return null;
  const tokenHash = auth.hashSessionToken(token);
  const s = await store.findSessionByTokenHash(tokenHash);
  if (!s) return null;
  if (s.role !== 'owner') {
    // Check ban / existence
    const u = await store.getUserById(s.userId);
    if (!u || u.banned) {
      await store.revokeSessionsForUser(s.userId);
      return null;
    }
  }
  return { ...s, token, tokenHash };
}

function setSessionCookie(resHeaders, token, clear) {
  const c = auth.makeSessionCookie(token || '', { clear });
  // append Set-Cookie
  const prev = resHeaders['Set-Cookie'];
  if (!prev) resHeaders['Set-Cookie'] = c;
  else if (Array.isArray(prev)) prev.push(c);
  else resHeaders['Set-Cookie'] = [prev, c];
  return resHeaders;
}

function withCors(req, extra = {}) {
  return { ...sec.corsHeaders(req), ...extra };
}

function cleanName(s) { return sec.cleanName(s); }
function cleanText(s, n) { return sec.cleanText(s, n); }
function safeHref(v) { return sec.safeHref(v); }

// --- API router ---
async function handleAPI(req, res, url) {
  await ensureOwner();
  const p = url.pathname;
  const method = req.method;
  const cors = withCors(req);
  if (!requireSameOriginForCookies(req, res)) return;

  // Parse body for mutating methods
  let body = {};
  if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
    // DELETE may have no body; POST usually does
    try { body = await readBody(req); } catch (e) { return fail(res, e.status || 400, 'بدنه درخواست نامعتبر است.', cors); }
    if (!sec.isPlainObject(body)) body = {};
  }

  const session = await getSession(req);
  const ip = getIp(req) || 'unknown';

  // Basic rate limit per IP for API
  if (!rateLimitOr429(res, `api:${ip}`, 240, 60_000, 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.')) return;

  // --- Public endpoints ---
  if (p === '/api/status' && method === 'GET') {
    const stats = await store.getStats().catch(() => ({ players: 0, clans: 0, activeWar: false, chat: 0 }));
    return ok(res, {
      online: true, version: 2, storage: 'postgres',
      loggedIn: !!session,
      user: session ? { username: session.username, role: session.role } : null,
      clans: stats.clans, activeWar: stats.activeWar, ownerConfigured: true, registerClosed: true, chat: true, players: stats.players
    }, cors);
  }

  if (p === '/api/register' && method === 'POST') {
    return fail(res, 403, 'ثبت‌نام عمومی بسته است. بازیکن‌ها را مالک اضافه می‌کند.', cors);
  }

  if (p === '/api/login' && method === 'POST') {
    if (!rateLimitOr429(res, `login:${ip}`, 20, 60_000, 'تلاش ورود زیاد بود. کمی بعد دوباره تلاش کنید.')) return;
    const username = cleanName(body.username);
    const pass = String(body.password || '');
    if (username.length < 2 || pass.length < 1) return fail(res, 400, 'نام کاربری یا رمز عبور نامعتبر است.', cors);

    // DB-backed brute-force protection (per username+ip)
    const attemptKey = `login:${username}:${ip}`;
    const blocked = await store.isLoginBlocked(attemptKey);
    if (blocked.blocked) {
      return fail(res, 429, 'تلاش ورود زیاد بود. چند دقیقه بعد دوباره تلاش کنید.', { ...cors, 'Retry-After': String(Math.ceil((blocked.retryAfterMs || 60000) / 1000)) });
    }

    const user = await store.getUserByUsernameLc(username);
    const valid = user ? auth.verifyPassword(pass, user.passwordSalt, user.passwordHash) : false;
    if (!user || !valid) {
      await store.recordLoginFailure(attemptKey, { windowMs: 15 * 60_000, maxAttempts: 8, blockMs: 15 * 60_000 });
      return fail(res, 401, 'نام کاربری یا رمز عبور اشتباه است.', cors);
    }
    if (user.banned) return fail(res, 403, 'این حساب مسدود شده است. با مالک تماس بگیر.', cors);

    await store.clearLoginAttempts(attemptKey).catch(() => {});
    await store.revokeSessionsForUser(user.id).catch(() => {}); // single active session policy (limits session sprawl)

    const token = auth.makeSessionToken();
    const tokenHash = auth.hashSessionToken(token);
    const expiresAt = Date.now() + auth.SESSION_TTL_MS;
    await store.createSession({ userId: user.id, role: user.role, tokenHash, expiresAt, ip, userAgent: auth.sanitizeUserAgent(req) });
    await store.touchUserLastSeen(user.id).catch(() => {});

    const headers = withCors(req);
    setSessionCookie(headers, token, false);
    return ok(res, { token, user: store.publicPlayer(user) }, headers);
  }

  if (p === '/api/logout' && method === 'POST') {
    const headers = withCors(req);
    if (session) await store.revokeSessionByTokenHash(session.tokenHash).catch(() => {});
    setSessionCookie(headers, '', true);
    return ok(res, {}, headers);
  }

  // Public reads
  if (p === '/api/leaderboard' && method === 'GET') {
    const list = await store.getLeaderboard(20);
    return ok(res, { list }, cors);
  }
  if (p === '/api/clans' && method === 'GET') {
    const list = await store.listClans();
    const war = await store.getActiveWar();
    return ok(res, { list: list.map(c => ({ id: c.id, name: c.name, tag: c.tag, leaderId: c.leaderId, members: c.members, trophies: c.trophies, warWins: c.warWins, warLosses: c.warLosses, createdAt: c.createdAt })), war }, cors);
  }
  if (p === '/api/war' && method === 'GET') {
    const w = await store.getActiveWar();
    if (!w) return ok(res, { war: null }, cors);
    const a = await store.getClanById(w.clanA);
    const b = await store.getClanById(w.clanB);
    return ok(res, { war: w, clans: { A: a, B: b } }, cors);
  }
  if (p === '/api/skins' && method === 'GET') {
    const list = await store.listSkins();
    return ok(res, { list: list.map(store.publicSkin) }, cors);
  }
  if (p === '/api/content' && method === 'GET') {
    const banner = await store.getBanner();
    const news = await store.listNews(50);
    return ok(res, { banner, news }, cors);
  }

  // --- Auth required ---
  if (!session) return fail(res, 401, 'ابتدا وارد شو.', cors);

  // Chat (authenticated)
  if (p === '/api/chat' && method === 'GET') {
    const scope = url.searchParams.get('scope') === 'clan' ? 'clan' : 'global';
    let clanId = url.searchParams.get('clanId') || null;
    if (scope === 'clan' && session.role !== 'owner' && !clanId) {
      const rec = await store.getUserById(session.userId);
      clanId = rec ? rec.clanId : null;
    }
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 60));
    const list = await store.listChat({ scope, clanId, limit });
    return ok(res, { list, scope, clanId }, cors);
  }
  if (p === '/api/chat' && method === 'POST') {
    if (!rateLimitOr429(res, `chat:${session.userId}`, 20, 30_000, 'پیام‌ها خیلی سریع ارسال می‌شوند.')) return;
    const text = cleanText(body.text, 240);
    if (!text) return fail(res, 400, 'متن پیام خالی است.', cors);
    const scope = body.scope === 'clan' ? 'clan' : 'global';
    let clanId = null;
    if (scope === 'clan') {
      if (session.role === 'owner') {
        clanId = body.clanId || null;
        if (!clanId || !(await store.getClanById(clanId))) return fail(res, 400, 'کلن نامعتبر است.', cors);
      } else {
        const rec = await store.getUserById(session.userId);
        if (!rec || !rec.clanId) return fail(res, 400, 'برای چت کلنی باید عضو کلن باشی.', cors);
        clanId = rec.clanId;
      }
    }
    const message = await store.createChatMessage({ id: store.uid(), userId: session.userId, username: session.username, role: session.role, scope, clanId, text, at: Date.now() });
    return ok(res, { message }, cors);
  }

  if (p === '/api/me' && method === 'GET') {
    if (session.role === 'owner') {
      return ok(res, { user: { id: session.userId, username: session.username, role: 'owner' }, game: null }, cors);
    }
    const rec = await store.getPublicUserById(session.userId);
    if (!rec) return fail(res, 404, 'کاربر پیدا نشد.', cors);
    return ok(res, { user: rec, game: rec.game || null }, cors);
  }

  if (p === '/api/save' && method === 'POST') {
    if (!rateLimitOr429(res, `save:${session.userId}`, 30, 60_000, 'ذخیره‌سازی خیلی زیاد است.')) return;
    if (session.role === 'owner') return fail(res, 403, 'مالک حساب بازی جداگانه ندارد.', cors);
    const rec = await store.getUserById(session.userId);
    if (!rec) return fail(res, 404, 'کاربر پیدا نشد.', cors);
    if (!sec.isPlainObject(body.game)) return fail(res, 400, 'داده بازی نامعتبر است.', cors);
    const game = body.game;
    // basic size/shape guard
    const gameStr = JSON.stringify(game);
    if (gameStr.length > 300_000) return fail(res, 413, 'داده بازی خیلی بزرگ است.', cors);
    const st = (game.stats && typeof game.stats === 'object') ? game.stats : {};
    const wins = Math.max(Number(rec.wins) || 0, Number(st.wins) || 0);
    const trophies = Math.max(Number(rec.trophies) || 0, (Number(st.wins) || 0) * 100 + (Number(st.nightmareWins) || 0) * 250);
    const updated = await store.updateUser(session.userId, { game, wins, trophies, lastSeen: Date.now() });
    return ok(res, { savedAt: updated.updatedAt }, cors);
  }

  // Clan actions
  if (p === '/api/clan/create' && method === 'POST') {
    if (session.role === 'owner') return fail(res, 403, 'مالک نمی‌تواند کلن بسازد.', cors);
    const rec = await store.getUserById(session.userId);
    if (!rec) return fail(res, 404, 'کاربر پیدا نشد.', cors);
    if (rec.clanId) return fail(res, 400, 'الان در یک کلن هستی.', cors);
    const name = cleanText(body.name, 30);
    const tag = cleanText(body.tag, 8).toUpperCase().replace(/\s/g, '');
    if (name.length < 2 || tag.length < 2) return fail(res, 400, 'نام و تگ کلن باید معتبر باشند.', cors);
    if (!/^[A-Z0-9آ-ی\-]{2,8}$/i.test(tag)) return fail(res, 400, 'تگ کلن نامعتبر است.', cors);
    if (await store.clanNameOrTagExists(name.toLowerCase(), tag)) return fail(res, 409, 'این نام یا تگ قبلاً استفاده شده.', cors);
    const id = store.uid();
    const clan = await store.createClan({ id, name, tag, leaderId: rec.id, createdAt: Date.now() });
    return ok(res, { clan: { id: clan.id, name: clan.name, tag: clan.tag, leaderId: clan.leaderId, members: clan.members, trophies: clan.trophies, warWins: clan.warWins, warLosses: clan.warLosses, createdAt: clan.createdAt } }, cors);
  }
  if (p === '/api/clan/join' && method === 'POST') {
    if (session.role === 'owner') return fail(res, 403, 'مالک کلن ندارد.', cors);
    const clanId = String(body.clanId || '');
    if (!clanId) return fail(res, 400, 'کلن نامعتبر است.', cors);
    const result = await store.joinClan({ clanId, userId: session.userId });
    if (result.error) return fail(res, 400, result.error, cors);
    const clan = await store.getClanById(clanId);
    return ok(res, { clan }, cors);
  }
  if (p === '/api/clan/leave' && method === 'POST') {
    if (session.role === 'owner') return fail(res, 400, 'مالک عضو کلن نیست.', cors);
    const result = await store.leaveClan({ userId: session.userId });
    if (result.error) return fail(res, 400, result.error, cors);
    return ok(res, {}, cors);
  }
  const clanView = /^\/api\/clan\/([^/]+)$/.exec(p);
  if (clanView && method === 'GET') {
    const clan = await store.getClanById(clanView[1]);
    if (!clan) return fail(res, 404, 'کلن پیدا نشد.', cors);
    const members = (await store.getClanMembers(clan.id)).map(m => ({
      username: m.username, trophies: m.trophies, wins: m.wins, leader: m.id === clan.leaderId, warScore: m.warScore
    }));
    return ok(res, { clan, members }, cors);
  }

  if (p === '/api/clan/war/attack' && method === 'POST') {
    if (session.role === 'owner') return fail(res, 403, 'مالک نمی‌تواند حمله کند.', cors);
    if (!rateLimitOr429(res, `attack:${session.userId}`, 60, 60_000, 'تعداد حمله زیاد است.')) return;
    const result = await store.attackWar({ userId: session.userId, points: body.points });
    if (result.error) return fail(res, result.status || 400, result.error, cors);
    return ok(res, { war: result.war, points: result.points }, cors);
  }

  // --- Owner endpoints ---
  if (p.startsWith('/api/owner/')) {
    if (session.role !== 'owner') return fail(res, 403, '??? ???? ?? ??? ??? ?????? ????.', cors);

    if (p === '/api/owner/players' && method === 'GET') {
      const players = await store.listPlayers();
      return ok(res, { players: players.map(store.publicPlayer) }, cors);
    }

    const pdetails = /^\/api\/owner\/player\/([^/]+)$/.exec(p);
    if (pdetails) {
      const id = decodeURIComponent(pdetails[1]);
      const rec = await store.getUserById(id);
      if (!rec || rec.role !== 'player') return fail(res, 404, '????? ???? ???.', cors);

      if (method === 'GET') return ok(res, { player: store.publicPlayer(rec) }, cors);

      if (method === 'POST') {
        const patch = sec.isPlainObject(body.patch) ? body.patch : {};
        const updates = {};
        if (patch.username) {
          const username = cleanName(patch.username);
          if (username.length < 3) return fail(res, 400, '??? ?????? ??????? ???.', cors);
          const other = await store.getUserByUsernameLc(username);
          if (other && other.id !== rec.id) return fail(res, 409, '??? ??? ?????? ????? ??????? ???.', cors);
          updates.username = username;
        }
        if (patch.password) {
          const pass = String(patch.password);
          if (pass.length < 4) return fail(res, 400, '??? ???? ???? ????? ? ??????? ????.', cors);
          updates.passwordSalt = auth.makeSalt();
          updates.passwordHash = auth.hashPass(pass, updates.passwordSalt);
        }
        if (patch.role === 'player' || patch.role === 'owner') {
          // don't allow promoting arbitrary players to owner through this endpoint
          if (patch.role === 'owner') return fail(res, 400, '??? owner ?? ???? ??? ???? ???? ????? ????.', cors);
          updates.role = patch.role;
        }
        if (patch.banned === true || patch.banned === false) {
          updates.banned = !!patch.banned;
          updates.bannedAt = patch.banned ? Date.now() : null;
        }
        if (patch.clanId === null || patch.clanId === '') updates.clanId = null;
        else if (typeof patch.clanId === 'string' && patch.clanId) {
          const c = await store.getClanById(patch.clanId);
          if (c) updates.clanId = patch.clanId;
        }
        if (patch.trophies != null) updates.trophies = Math.max(0, Math.round(Number(patch.trophies) || 0));
        if (patch.wins != null) updates.wins = Math.max(0, Math.round(Number(patch.wins) || 0));
        if (patch.warScore != null) updates.warScore = Math.max(0, Math.round(Number(patch.warScore) || 0));

        if (patch.clearGame === true) updates.game = {};
        if (sec.isPlainObject(patch.game)) {
          const gameStr = JSON.stringify(patch.game);
          if (gameStr.length > 300_000) return fail(res, 413, '???? ???? ???? ???? ???.', cors);
          if (patch.replaceGame === true) {
            updates.game = patch.game;
          } else {
            const base = (rec.game && typeof rec.game === 'object') ? rec.game : {};
            const merged = Object.assign({}, base, patch.game);
            if (sec.isPlainObject(patch.game.profile)) merged.profile = Object.assign({}, base.profile || {}, patch.game.profile);
            if (sec.isPlainObject(patch.game.stats)) merged.stats = Object.assign({}, base.stats || {}, patch.game.stats);
            updates.game = merged;
          }
        }

        const updated = await store.updateUser(rec.id, updates);
        if (patch.password || patch.banned === true) await store.revokeSessionsForUser(rec.id).catch(() => {});
        return ok(res, { player: store.publicPlayer(updated) }, cors);
      }

      if (method === 'DELETE') {
        // remove from clans/memberships and delete
        await withTransaction(async (c) => {
          await c.query('DELETE FROM clan_members WHERE user_id=$1', [rec.id]);
          await c.query('UPDATE clans SET leader_id = (SELECT user_id FROM clan_members WHERE clan_id=clans.id ORDER BY joined_at ASC LIMIT 1) WHERE leader_id=$1', [rec.id]);
          await c.query('DELETE FROM clans WHERE id IN (SELECT c.id FROM clans c LEFT JOIN clan_members m ON m.clan_id=c.id WHERE m.user_id IS NULL)');
          await c.query('DELETE FROM sessions WHERE user_id=$1', [rec.id]);
          await c.query('DELETE FROM users WHERE id=$1', [rec.id]);
        });
        return ok(res, {}, cors);
      }
    }

    if (p === '/api/owner/clans' && method === 'GET') {
      const clans = await store.listClans();
      return ok(res, { clans }, cors);
    }

    const oc = /^\/api\/owner\/clan\/([^/]+)$/.exec(p);
    if (oc && method === 'POST') {
      const clanId = decodeURIComponent(oc[1]);
      const c = await store.getClanById(clanId);
      if (!c) return fail(res, 404, '??? ???? ???.', cors);
      const patch = {};
      if (body.name) patch.name = cleanText(body.name, 30);
      if (body.tag) patch.tag = cleanText(body.tag, 8).toUpperCase().replace(/s/g, '');
      if (body.leaderId) {
        const members = await store.getClanMembers(clanId);
        if (members.some(m => m.id === body.leaderId)) patch.leaderId = body.leaderId;
      }
      const updated = await store.updateClan(clanId, patch);
      return ok(res, { clan: updated }, cors);
    }

    if (p === '/api/owner/war/start' && method === 'POST') {
      const a = body.clanA ? await store.getClanById(String(body.clanA)) : null;
      const b = body.clanB ? await store.getClanById(String(body.clanB)) : null;
      if (!a || !b || a.id === b.id) return fail(res, 400, '?? ??? ?????? ?????? ??.', cors);
      const hours = Math.max(1, Math.min(168, Number(body.hours) || 24));
      const war = await store.startWar({ id: store.uid(), clanA: a.id, clanB: b.id, hours });
      return ok(res, { war }, cors);
    }

    if (p === '/api/owner/war/end' && method === 'POST') {
      const result = await store.endActiveWar();
      if (result.error) return fail(res, result.status || 400, result.error, cors);
      const winner = result.winnerId ? await store.getClanById(result.winnerId) : null;
      return ok(res, { war: result.war, winner }, cors);
    }

    if (p === '/api/owner/history' && method === 'GET') {
      const history = await store.listWarHistory();
      return ok(res, { history }, cors);
    }

    if (p === '/api/owner/stats' && method === 'GET') {
      const stats = await store.getStats();
      return ok(res, { ...stats, dataDir: 'neon-postgres' }, cors);
    }

    if (p === '/api/owner/account/create' && method === 'POST') {
      const username = cleanName(body.username);
      const pass = String(body.password || '');
      if (username.length < 3) return fail(res, 400, '??? ?????? ???? ????? ? ??????? ????.', cors);
      if (pass.length < 4) return fail(res, 400, '??? ???? ???? ????? ? ??????? ????.', cors);
      const existing = await store.getUserByUsernameLc(username);
      if (existing) return fail(res, 409, '??? ??? ?????? ????? ??????? ???.', cors);
      const salt = auth.makeSalt();
      const rec = await store.createPlayer({
        id: store.uid(), username, salt, passwordHash: auth.hashPass(pass, salt), role: 'player',
        clanId: null, trophies: 0, wins: 0, warScore: 0, banned: false, bannedAt: null,
        createdAt: Date.now(), updatedAt: Date.now(), lastSeen: Date.now(),
        game: sec.isPlainObject(body.game) ? body.game : {
          version: 3,
          profile: { name: username, character: 'karimi', level: 1, xp: 0, coins: Math.max(0, Number(body.coins) || 0) },
          ownedPortraits: ['karimi'],
          stats: { runs: 0, wins: 0, deaths: 0, chestsOpened: 0, fusesFound: 0, notesFound: 0, playTime: 0, bestSurvival: 0, bestChallenge: 0, coinsEarned: 0, itemsFound: 0, stonesThrown: 0, noSprintRuns: 0, nightmareWins: 0, secretsFound: 0 }
        }
      });
      return ok(res, { player: store.publicPlayer(rec) }, cors);
    }

    if (p === '/api/owner/export' && method === 'GET') {
      const [players, clans, warsActive, history, chat, skins, banner, news, stats] = await Promise.all([
        store.listPlayers(), store.listClans(), store.getActiveWar(), store.listWarHistory(),
        store.listChatAll(), store.listSkins(), store.getBanner(), store.listNews(100), store.getStats()
      ]);
      const wars = warsActive ? [warsActive] : [];
      return ok(res, {
        export: {
          format: 'zirzamin-backup', version: 2, exportedAt: Date.now(), storage: 'postgres',
          players: players.map(store.publicPlayer),
          clans, wars, history, chat, skins: skins.map(store.publicSkin), content: { banner, news }, stats
        }
      }, cors);
    }

    if (p === '/api/owner/bulk' && method === 'POST') {
      const ids = Array.isArray(body.ids) ? body.ids.slice(0, 250).map(String) : [];
      const action = String(body.action || '');
      const amount = Math.abs(Math.round(Number(body.amount) || 0));
      const map = {
        ban: 'ban', unban: 'unban', delete: 'delete',
        coins: 'grantCoins', trophies: 'grantTrophies', score: 'grantWarScore',
        grantCoins: 'grantCoins', grantTrophies: 'grantTrophies', grantWarScore: 'grantWarScore'
      };
      const act = map[action];
      if (!act) return fail(res, 400, '?????? ??????? ???.', cors);
      let affected = 0;
      let deleted = 0;
      for (const id of ids) {
        const rec = await store.getUserById(id);
        if (!rec || rec.role !== 'player') continue;
        if (act === 'delete') {
          await withTransaction(async (c) => {
            await c.query('DELETE FROM clan_members WHERE user_id=$1', [id]);
            await c.query('UPDATE clans SET leader_id = (SELECT user_id FROM clan_members WHERE clan_id=clans.id ORDER BY joined_at ASC LIMIT 1) WHERE leader_id=$1', [id]);
            await c.query('DELETE FROM clans WHERE id IN (SELECT c.id FROM clans c LEFT JOIN clan_members m ON m.clan_id=c.id WHERE m.user_id IS NULL)');
            await c.query('DELETE FROM sessions WHERE user_id=$1', [id]);
            await c.query('DELETE FROM users WHERE id=$1', [id]);
          });
          deleted++; affected++; continue;
        }
        if (act === 'ban' || act === 'unban') {
          await store.updateUser(id, { banned: act === 'ban', bannedAt: act === 'ban' ? Date.now() : null });
          if (act === 'ban') await store.revokeSessionsForUser(id).catch(() => {});
          affected++; continue;
        }
        if (act === 'grantCoins') {
          const game = (rec.game && typeof rec.game === 'object') ? rec.game : {};
          if (!game.profile || typeof game.profile !== 'object') game.profile = { name: rec.username, coins: 0, level: 1, xp: 0 };
          game.profile.coins = Math.max(0, (Number(game.profile.coins) || 0) + amount);
          await store.updateUser(id, { game });
          affected++; continue;
        }
        if (act === 'grantTrophies') { await store.updateUser(id, { trophies: Math.max(0, (Number(rec.trophies) || 0) + amount) }); affected++; continue; }
        if (act === 'grantWarScore') { await store.updateUser(id, { warScore: Math.max(0, (Number(rec.warScore) || 0) + amount) }); affected++; continue; }
      }
      return ok(res, { affected, deleted }, cors);
    }

    if (p === '/api/owner/chat' && method === 'GET') {
      const list = await store.listChatAll();
      return ok(res, { list }, cors);
    }
    if (p === '/api/owner/chat' && method === 'DELETE') {
      await store.clearChat();
      return ok(res, {}, cors);
    }

    // --- Skins (owner) ---
    if (p === '/api/owner/skins' && method === 'GET') {
      const skins = await store.listSkins();
      return ok(res, { skins: skins.map(store.publicSkin) }, cors);
    }
    if (p === '/api/owner/skins' && method === 'POST') {
      if (!rateLimitOr429(res, `skin-upload:${session.userId}`, 10, 60_000, '????? ????? ???? ???.')) return;
      const name = cleanText(body.name, 30);
      if (!name) return fail(res, 400, '??? ????? ???? ???.', cors);
      const mime = String(body.mime || '').toLowerCase();
      let data = String(body.data || '');
      if (/^data:/i.test(data)) {
        const comma = data.indexOf(',');
        data = comma >= 0 ? data.slice(comma + 1) : '';
      }
      if (!data || data.length > 1_800_000 || !/^[A-Za-z0-9+/=\s]+$/.test(data)) {
        return fail(res, 400, '???? ????? ??????? ???.', cors);
      }
      let buf;
      try { buf = Buffer.from(data.replace(/\s/g, ''), 'base64'); }
      catch { return fail(res, 400, '???? ????? ??????? ???.', cors); }
      const vErr = blobStore.validateImageBuffer(buf, mime);
      if (vErr) return fail(res, 400, vErr, cors);
      if (!blobStore.isBlobConfigured()) {
        return fail(res, 503, '?????????? ???? ???????? ???? ??? (BLOB_READ_WRITE_TOKEN ????? ????).', cors);
      }

      let id = String(body.id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
      if (id.length < 2) id = 'skin-' + crypto.randomBytes(5).toString('hex');
      const existing = await store.getSkinById(id);
      if (existing) id = 'skin-' + crypto.randomBytes(5).toString('hex');

      const uploaded = await blobStore.uploadSkinImage({ id, buffer: buf, mime });
      const accent = /^#[0-9a-f]{6}$/i.test(String(body.accent || '')) ? String(body.accent) : '#6d7cff';
      const rec = await store.createSkin({
        id,
        name,
        file: uploaded.url,
        accent,
        desc: cleanText(body.desc, 140),
        price: Math.max(0, Math.min(100000, Math.round(Number(body.price) || 0))),
        mime,
        size: buf.length,
        createdAt: Date.now(),
        blobUrl: uploaded.url,
        blobPath: uploaded.pathname,
      });
      return ok(res, { skin: store.publicSkin(rec) }, cors);
    }

    const skinDel = /^\/api\/owner\/skins\/([^/]+)$/.exec(p);
    if (skinDel && method === 'DELETE') {
      const id = decodeURIComponent(skinDel[1]).replace(/[^a-zA-Z0-9_-]/g, '');
      const rec = await store.getSkinById(id);
      if (!rec) return fail(res, 404, '????? ???? ???.', cors);
      await store.deleteSkin(id);
      if (rec.blobUrl || rec.blobPath) {
        await blobStore.deleteSkinImage({ url: rec.blobUrl, pathname: rec.blobPath });
      }
      return ok(res, {}, cors);
    }

    // --- Content (owner) ---
    if (p === '/api/owner/content/banner' && method === 'POST') {
      const tone = String(body.tone || 'blue');
      const banner = await store.updateBanner({
        enabled: body.enabled === true || body.enabled === 1 || body.enabled === 'true' || body.enabled === 'on',
        title: cleanText(body.title, 70),
        text: cleanText(body.text, 180),
        cta: cleanText(body.cta, 30),
        href: safeHref(body.href) || '#home',
        tone: ['blue', 'teal', 'amber', 'purple', 'red'].includes(tone) ? tone : 'blue',
      });
      return ok(res, { banner }, cors);
    }

    if (p === '/api/owner/content/news' && method === 'POST') {
      const title = cleanText(body.title, 90);
      const text = cleanText(body.text, 700);
      if (!title || !text) return fail(res, 400, '????? ? ??? ??? ???? ???.', cors);
      const item = await store.createNews({
        id: 'news-' + crypto.randomBytes(6).toString('hex'),
        title,
        text,
        tag: cleanText(body.tag, 24) || '???????',
        createdAt: Date.now(),
      });
      return ok(res, { item }, cors);
    }

    const newsDel = /^\/api\/owner\/content\/news\/([^/]+)$/.exec(p);
    if (newsDel && method === 'DELETE') {
      const deleted = await store.deleteNews(decodeURIComponent(newsDel[1]));
      if (!deleted) return fail(res, 404, '??? ???? ???.', cors);
      return ok(res, {}, cors);
    }
  }

  return fail(res, 404, '???? API ???? ???.', cors);
}

// --- HTTP handler / Vercel serverless entry ---
async function handler(req, res) {
  // Ensure URL is parseable (Vercel provides req.url)
  const rawUrl = req.url || '/';
  let url;
  try { url = new URL(rawUrl, 'http://localhost'); }
  catch { return fail(res, 400, 'bad request'); }

  const cors = withCors(req);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...cors, ...sec.securityHeaders(), 'Access-Control-Max-Age': '86400' });
    res.end();
    return;
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    try {
      await healthCheck();
      return ok(res, { status: 'healthy', db: 'ok', storage: 'postgres' }, cors);
    } catch (e) {
      return fail(res, 503, 'Database unavailable: ' + (e.message || 'error'), cors);
    }
  }

  if (url.pathname.startsWith('/api/')) {
    try {
      return await handleAPI(req, res, url);
    } catch (err) {
      console.error('[api] error', err && err.stack || err);
      if (!res.headersSent) {
        const status = Number(err?.status) || 500;
        const msg = (status < 500 || status === 503) ? (err.message || '???') : '???? ????.';
        return fail(res, status, msg, cors);
      }
    }
    return;
  }

  // Non-API: in local dev serve static; on Vercel static is handled by platform.
  if (IS_VERCEL) {
    return fail(res, 404, 'not found', cors);
  }
  return serveStatic(req, res, url.pathname);
}

// --- Local static serving (dev only) ---
const fs = require('node:fs');
const path = require('node:path');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav'
};
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const full = path.resolve(ROOT, '.' + rel);
  if (!full.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) {
      // SPA-ish fallback to index.html
      const idx = path.join(ROOT, 'index.html');
      if (fs.existsSync(idx)) {
        res.writeHead(200, { 'Content-Type': MIME['.html'], ...sec.securityHeaders() });
        fs.createReadStream(idx).pipe(res);
      } else { res.writeHead(404); res.end('not found'); }
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ...sec.securityHeaders(),
    });
    fs.createReadStream(full).pipe(res);
  });
}

module.exports = { handler, ROOT, IS_VERCEL };
