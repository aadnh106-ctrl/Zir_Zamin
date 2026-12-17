/* =========================================================
   ??? ???? - ???? ???? (???? ???????)
   ???? ?????? ?? ??????? JSON. ???? ???? ?? Vercel Serverless.
   ??? ???? ??: node server.js
   ???????? ?????: PORT, OWNER_USER, OWNER_PASS
   ========================================================= */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const IS_VERCEL = !!process.env.VERCEL;
const BUNDLED_DATA = path.join(ROOT, 'data');
const DATA = IS_VERCEL ? path.join('/tmp', 'zirzamin-data') : BUNDLED_DATA;
const PORT = Number(process.env.PORT || 8080);
const OWNER_USER = (process.env.OWNER_USER || 'owner').toLowerCase();
const OWNER_PASS = process.env.OWNER_PASS || 'owner123';

/* ---------- ابزارهای فایل JSON ---------- */
function atomicWrite(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}
function ensureData() {
  if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });
  // On Vercel, seed writable /tmp data from bundled repo data when missing.
  const seed = (name) => {
    const dest = path.join(DATA, name);
    if (fs.existsSync(dest)) return false;
    const src = path.join(BUNDLED_DATA, name);
    if (src !== dest && fs.existsSync(src)) {
      try { fs.copyFileSync(src, dest); return true; } catch (e) { /* fall through */ }
    }
    return false;
  };
  const arrayFiles = ['players.json', 'clans.json', 'wars.json', 'warHistory.json', 'chat.json', 'skins.json'];
  arrayFiles.forEach(f => { if (!seed(f)) { const p = path.join(DATA, f); if (!fs.existsSync(p)) atomicWrite(p, []); } });
  if (!seed('content.json')) {
    const p = path.join(DATA, 'content.json');
    if (!fs.existsSync(p)) atomicWrite(p, { banner: { enabled: false, title: '', text: '', cta: '', href: '#home', tone: 'blue' }, news: [] });
  }
  if (!seed('owner.json')) { /* owner created below if missing */ }
}
ensureData();
function readJSON(file, fallback) {
  try {
    const raw = fs.readFileSync(path.join(DATA, file), 'utf8');
    const v = JSON.parse(raw);
    return v == null ? fallback : v;
  } catch (e) { return fallback; }
}
function savePlayers(a) { atomicWrite(path.join(DATA, 'players.json'), a); }
function saveClans(a) { atomicWrite(path.join(DATA, 'clans.json'), a); }
function saveWars(a) { atomicWrite(path.join(DATA, 'wars.json'), a); }
function saveHistory(a) { atomicWrite(path.join(DATA, 'warHistory.json'), a); }
function saveChat(a) { atomicWrite(path.join(DATA, 'chat.json'), a); }
function saveSkins(a) { atomicWrite(path.join(DATA, 'skins.json'), a); }
function saveContent(a) { atomicWrite(path.join(DATA, 'content.json'), a); }

let players = readJSON('players.json', []);
let clans = readJSON('clans.json', []);
let wars = readJSON('wars.json', []);
let history = readJSON('warHistory.json', []);
let chat = readJSON('chat.json', []);
if (!Array.isArray(players)) players = [];
if (!Array.isArray(clans)) clans = [];
if (!Array.isArray(wars)) wars = [];
if (!Array.isArray(history)) history = [];
if (!Array.isArray(chat)) chat = [];

let skins = readJSON('skins.json', []);
if (!Array.isArray(skins)) skins = [];
let content = readJSON('content.json', {});
if (!content || typeof content !== 'object') content = {};
if (!content.banner || typeof content.banner !== 'object') content.banner = {};
if (!Array.isArray(content.news)) content.news = [];
const BUNDLED_PICS = path.join(ROOT, 'pics');
const PICS = IS_VERCEL ? path.join('/tmp', 'zirzamin-pics') : BUNDLED_PICS;
if (IS_VERCEL && !fs.existsSync(PICS)) { try { fs.mkdirSync(PICS, { recursive: true }); } catch (e) {} }

function publicSkin(s) {
  return {
    id: s.id, name: s.name, file: s.file, accent: s.accent || '#6d7cff',
    desc: s.desc || '', price: Number(s.price) || 0, mime: s.mime,
    size: s.size || 0, createdAt: s.createdAt || 0
  };
}
const IMAGE_TYPES = {
  'image/jpeg': { ext: 'jpg', magic: b => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', magic: b => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a },
  'image/gif': { ext: 'gif', magic: b => b.length > 4 && b.toString('ascii', 0, 4) === 'GIF8' },
  'image/webp': { ext: 'webp', magic: b => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' }
};
function safeHref(v) {
  const s = cleanText(v, 180);
  if (/^(https?:\/\/|\/|#)/i.test(s)) return s;
  return '';
}

/* ---------- رمز عبور ---------- */
function hashPass(pass, salt) {
  return crypto.scryptSync(String(pass), salt, 64).toString('hex');
}
function makeSalt() { return crypto.randomBytes(16).toString('hex'); }
function safeEqual(a, b) {
  const ba = Buffer.from(String(a), 'hex');
  const bb = Buffer.from(String(b), 'hex');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
let owner = readJSON('owner.json', null);
if (!owner || !owner.username) {
  const salt = makeSalt();
  owner = { username: OWNER_USER, salt, passwordHash: hashPass(OWNER_PASS, salt), role: 'owner', createdAt: Date.now() };
  atomicWrite(path.join(DATA, 'owner.json'), owner);
  console.log('=====================================================');
  console.log('حساب مالک ساخته شد: نام کاربری = ' + owner.username + '   رمز = ' + OWNER_PASS);
  console.log('برای امنیت، سرور را با OWNER_USER و OWNER_PASS دلخواه اجرا کنید.');
  console.log('=====================================================');
}

/* ---------- نشستها ---------- */
const sessions = new Map();
const chatRate = new Map();
const SESSION_MS = 30 * 24 * 3600 * 1000;
function newSession(account) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    id: account.id || 'owner', username: account.username,
    role: account.role || 'player', expires: Date.now() + SESSION_MS
  });
  return token;
}
function auth(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s) return null;
  if (s.expires < Date.now()) { sessions.delete(m[1]); return null; }
  if (s.role !== 'owner') {
    const rec = findPlayer(s.id);
    if (!rec || rec.banned) {
      for (const [t, sess] of sessions) if (sess.id === s.id) sessions.delete(t);
      return null;
    }
  }
  return s;
}
setInterval(() => {
  const now = Date.now();
  for (const [t, s] of sessions) if (s.expires < now) sessions.delete(t);
}, 3600 * 1000).unref();

/* ---------- کمکیها ---------- */
const uid = () => crypto.randomBytes(9).toString('hex');
const cleanName = s => String(s || '').trim().toLowerCase().replace(/[<>]/g, '').slice(0, 24);
const cleanText = (s, n = 40) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);
function dropSessions(id) {
  for (const [t, sess] of sessions) if (sess.id === id) sessions.delete(t);
}
function makePlayerRecord(username, pass, opts) {
  opts = opts || {};
  const salt = makeSalt();
  const baseGame = {
    version: 3,
    profile: { name: username, character: 'karimi', level: 1, xp: 0, coins: Math.max(0, Number(opts.coins) || 0) },
    ownedPortraits: ['karimi'],
    stats: { runs: 0, wins: 0, deaths: 0, chestsOpened: 0, fusesFound: 0, notesFound: 0, playTime: 0, bestSurvival: 0, bestChallenge: 0, coinsEarned: 0, itemsFound: 0, stonesThrown: 0, noSprintRuns: 0, nightmareWins: 0, secretsFound: 0 }
  };
  let game = baseGame;
  if (opts.game && typeof opts.game === 'object') {
    game = Object.assign({}, baseGame, opts.game);
    if (opts.game.profile) game.profile = Object.assign({}, baseGame.profile, opts.game.profile);
    if (opts.game.stats) game.stats = Object.assign({}, baseGame.stats, opts.game.stats);
  }
  if (opts.coins != null) game.profile.coins = Math.max(0, Number(opts.coins) || 0);
  return {
    id: uid(), username, salt, passwordHash: hashPass(pass, salt), role: opts.role === 'owner' ? 'owner' : 'player',
    clanId: null, trophies: 0, wins: 0, warScore: 0, banned: false, bannedAt: null,
    createdAt: Date.now(), updatedAt: Date.now(), lastSeen: Date.now(), game
  };
}
function findPlayer(id) { return players.find(p => p.id === id); }
function findClan(id) { return clans.find(c => c.id === id); }
function publicPlayer(p) {
  return {
    id: p.id, username: p.username, role: p.role, clanId: p.clanId || null,
    trophies: p.trophies || 0, wins: p.wins || 0, warScore: p.warScore || 0,
    banned: !!p.banned, bannedAt: p.bannedAt || null,
    createdAt: p.createdAt, updatedAt: p.updatedAt, lastSeen: p.lastSeen || null, game: p.game || null
  };
}
function publicClan(c) {
  return {
    id: c.id, name: c.name, tag: c.tag, leaderId: c.leaderId,
    members: c.members.length, trophies: c.trophies || 0,
    warWins: c.warWins || 0, warLosses: c.warLosses || 0, createdAt: c.createdAt
  };
}
function activeWar() { return wars.find(w => w.status === 'active') || null; }

/* ---------- بدنهٔ درخواست ---------- */
function readBody(req) {
  // Vercel may pre-parse JSON body
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try { return Promise.resolve(req.body ? JSON.parse(req.body) : {}); }
    catch (e) { return Promise.reject(new Error('invalid json')); }
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 2 * 1024 * 1024) { reject(new Error('body too large')); try { req.destroy(); } catch (e) {} return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(new Error('invalid json')); }
    });
    req.on('error', reject);
  });
}

/* ---------- پاسخ ---------- */
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
  });
  res.end(body);
}
const ok = (res, data) => json(res, 200, Object.assign({ ok: true }, data || {}));
const fail = (res, code, msg) => json(res, code, { ok: false, error: msg });

/* ---------- فایلهای ایستا ---------- */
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
      const idx = path.join(ROOT, 'index.html');
      if (fs.existsSync(idx)) {
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        fs.createReadStream(idx).pipe(res);
      } else { res.writeHead(404); res.end('not found'); }
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(full).pipe(res);
  });
}

/* =========================================================
   API
   ========================================================= */
async function handleAPI(req, res, url) {
  const p = url.pathname;
  const method = req.method;
  const session = auth(req);
  const body = (method === 'POST') ? await readBody(req) : {};

  if (p === '/api/status' && method === 'GET') {
    return ok(res, {
      online: true, version: 1, loggedIn: !!session,
      user: session ? { username: session.username, role: session.role } : null,
      clans: clans.length, activeWar: !!activeWar(), ownerConfigured: true, registerClosed: true, chat: true, players: players.length
    });
  }

  if (p === '/api/register' && method === 'POST') {
    return fail(res, 403, 'ثبتنام عمومی بسته است. حسابها را فقط مالک میسازد.');
  }

  if (p === '/api/login' && method === 'POST') {
    const username = cleanName(body.username);
    const pass = String(body.password || '');
    if (username === owner.username && safeEqual(hashPass(pass, owner.salt), owner.passwordHash)) {
      return ok(res, { token: newSession({ id: 'owner', username, role: 'owner' }), user: { id: 'owner', username, role: 'owner' } });
    }
    const rec = players.find(x => x.username === username);
    if (rec && rec.banned) return fail(res, 403, 'این حساب مسدود شده است. با مالک تماس بگیر.');
    if (!rec || !safeEqual(hashPass(pass, rec.salt), rec.passwordHash)) {
      return fail(res, 401, 'نام کاربری یا رمز عبور اشتباه است.');
    }
    rec.lastSeen = Date.now(); savePlayers(players);
    return ok(res, { token: newSession(rec), user: publicPlayer(rec) });
  }

  if (p === '/api/logout' && method === 'POST') {
    const h = req.headers.authorization || '';
    const m = /^Bearer\s+(.+)$/i.exec(h);
    if (m) sessions.delete(m[1]);
    return ok(res);
  }

  /* ==== عمومی (بدون ورود) ==== */
  if (p === '/api/leaderboard' && method === 'GET') {
    const list = players.slice().sort((a, b) =>
      ((b.trophies || 0) - (a.trophies || 0)) || ((b.wins || 0) - (a.wins || 0))
    ).slice(0, 20).map(x => ({
      username: x.username, trophies: x.trophies || 0, wins: x.wins || 0,
      clan: x.clanId ? (findClan(x.clanId) || {}).tag || '' : ''
    }));
    return ok(res, { list });
  }
  if (p === '/api/clans' && method === 'GET') {
    return ok(res, { list: clans.map(publicClan), war: activeWar() });
  }
  if (p === '/api/war' && method === 'GET') {
    const w = activeWar();
    if (!w) return ok(res, { war: null });
    const a = findClan(w.clanA), b = findClan(w.clanB);
    return ok(res, { war: w, clans: { A: a ? publicClan(a) : null, B: b ? publicClan(b) : null } });
  }
  if (p === '/api/skins' && method === 'GET') {
    return ok(res, { list: skins.map(publicSkin) });
  }
  if (p === '/api/content' && method === 'GET') {
    return ok(res, { banner: content.banner, news: content.news.slice(0, 50) });
  }

  /* ==== نیاز به ورود ==== */
  if (!session) return fail(res, 401, 'وارد شوید.');

  /* ==== چت همگانی و قبیلهای ==== */
  if (p === '/api/chat' && method === 'GET') {
    const scope = url.searchParams.get('scope') === 'clan' ? 'clan' : 'global';
    let clanId = url.searchParams.get('clanId') || null;
    if (scope === 'clan' && session.role !== 'owner' && !clanId) {
      const rec = findPlayer(session.id);
      clanId = rec ? rec.clanId : null;
    }
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 60));
    const list = chat.filter(m => scope === 'clan'
      ? (m.scope === 'clan' && (!clanId || m.clanId === clanId))
      : m.scope === 'global').slice(-limit);
    return ok(res, { list, scope, clanId });
  }
  if (p === '/api/chat' && method === 'POST') {
    const text = cleanText(body.text, 240);
    if (!text) return fail(res, 400, 'پیام خالی است.');
    const now = Date.now();
    if (now - (chatRate.get(session.id) || 0) < 900) return fail(res, 429, 'خیلی سریع پیام میفرستی.');
    chatRate.set(session.id, now);
    const scope = body.scope === 'clan' ? 'clan' : 'global';
    let clanId = null;
    if (scope === 'clan') {
      if (session.role === 'owner') {
        clanId = body.clanId || null;
        if (!clanId || !findClan(clanId)) return fail(res, 400, 'قبیلهٔ نامعتبر.');
      } else {
        const rec = findPlayer(session.id);
        if (!rec || !rec.clanId) return fail(res, 400, 'برای چت قبیلهای باید عضو قبیلهای باشی.');
        clanId = rec.clanId;
      }
    }
    const message = { id: uid(), userId: session.id, username: session.username, role: session.role, scope, clanId, text, at: now };
    chat.push(message);
    if (chat.length > 500) chat = chat.slice(-500);
    saveChat(chat);
    return ok(res, { message });
  }

  if (p === '/api/me' && method === 'GET') {
    const rec = session.role === 'owner' ? null : findPlayer(session.id);
    return ok(res, {
      user: session.role === 'owner' ? { id: 'owner', username: session.username, role: 'owner' } : publicPlayer(rec),
      game: rec ? rec.game : null
    });
  }

  if (p === '/api/save' && method === 'POST') {
    if (session.role === 'owner') return fail(res, 403, 'حساب مالک بازی ذخیره نمیکند.');
    const rec = findPlayer(session.id);
    if (!rec) return fail(res, 404, 'بازیکن پیدا نشد.');
    if (!body.game || typeof body.game !== 'object') return fail(res, 400, 'دادهٔ بازی نامعتبر.');
    rec.game = body.game;
    rec.updatedAt = Date.now();
    const st = (body.game.stats || {});
    rec.wins = Math.max(rec.wins || 0, st.wins || 0);
    rec.trophies = Math.max(rec.trophies || 0, (st.wins || 0) * 100 + (st.nightmareWins || 0) * 250);
    savePlayers(players);
    return ok(res, { savedAt: rec.updatedAt });
  }

  /* ==== قبیلهها ==== */
  if (p === '/api/clan/create' && method === 'POST') {
    if (session.role === 'owner') return fail(res, 403, 'مالک نمیتواند عضو قبیله شود.');
    const rec = findPlayer(session.id);
    if (!rec) return fail(res, 404, 'بازیکن پیدا نشد.');
    if (rec.clanId) return fail(res, 400, 'تو در قبیلهای هستی.');
    const name = cleanText(body.name, 30), tag = cleanText(body.tag, 8).toUpperCase().replace(/\s/g, '');
    if (name.length < 2 || tag.length < 2) return fail(res, 400, 'نام و علامت قبیله لازم است.');
    if (clans.some(c => c.tag === tag || c.name.toLowerCase() === name.toLowerCase())) return fail(res, 409, 'قبیلهای با این نام یا علامت وجود دارد.');
    const clan = {
      id: uid(), name, tag, leaderId: rec.id, members: [rec.id],
      trophies: rec.trophies || 0, warWins: 0, warLosses: 0, createdAt: Date.now()
    };
    clans.push(clan); rec.clanId = clan.id;
    saveClans(clans); savePlayers(players);
    return ok(res, { clan: publicClan(clan) });
  }
  if (p === '/api/clan/join' && method === 'POST') {
    const rec = findPlayer(session.id);
    if (!rec) return fail(res, 404, 'بازیکن پیدا نشد.');
    if (rec.clanId) return fail(res, 400, 'اول از قبیلهٔ فعلی خارج شو.');
    const clan = findClan(body.clanId);
    if (!clan) return fail(res, 404, 'قبیله پیدا نشد.');
    if (clan.members.length >= 30) return fail(res, 400, 'قبیله پر است (حداکثر ۳۰ عضو).');
    clan.members.push(rec.id); rec.clanId = clan.id;
    clan.trophies = (clan.trophies || 0) + (rec.trophies || 0);
    saveClans(clans); savePlayers(players);
    return ok(res, { clan: publicClan(clan) });
  }
  if (p === '/api/clan/leave' && method === 'POST') {
    const rec = findPlayer(session.id);
    if (!rec || !rec.clanId) return fail(res, 400, 'تو در قبیلهای نیستی.');
    const clan = findClan(rec.clanId);
    if (clan) {
      clan.members = clan.members.filter(id => id !== rec.id);
      clan.trophies = Math.max(0, (clan.trophies || 0) - (rec.trophies || 0));
      if (clan.leaderId === rec.id && clan.members.length) clan.leaderId = clan.members[0];
      if (!clan.members.length) clans = clans.filter(c => c !== clan);
      saveClans(clans);
    }
    rec.clanId = null; savePlayers(players);
    return ok(res);
  }
  const clanView = /^\/api\/clan\/([^/]+)$/.exec(p);
  if (clanView && method === 'GET') {
    const clan = findClan(clanView[1]);
    if (!clan) return fail(res, 404, 'قبیله پیدا نشد.');
    const members = clan.members.map(id => findPlayer(id)).filter(Boolean).map(x => ({
      username: x.username, trophies: x.trophies || 0, wins: x.wins || 0,
      leader: x.id === clan.leaderId, warScore: x.warScore || 0
    }));
    return ok(res, { clan: publicClan(clan), members });
  }

  /* ==== جنگ قبیلها ==== */
  if (p === '/api/clan/war/attack' && method === 'POST') {
    if (session.role === 'owner') return fail(res, 403, 'مالک حمله نمیکند.');
    const rec = findPlayer(session.id);
    if (!rec || !rec.clanId) return fail(res, 400, 'برای حمله باید عضو قبیلهای باشی.');
    const w = activeWar();
    if (!w) return fail(res, 400, 'در حال حاضر جنگی فعال نیست.');
    if (w.clanA !== rec.clanId && w.clanB !== rec.clanId) return fail(res, 400, 'قبیلهٔ تو در جنگ نیست.');
    if (w.endsAt < Date.now()) return fail(res, 400, 'زمان جنگ تمام شده.');
    const pts = Math.max(1, Math.min(500, Math.round(Number(body.points) || 10)));
    if (w.clanA === rec.clanId) w.scores.A += pts; else w.scores.B += pts;
    rec.warScore = (rec.warScore || 0) + pts;
    rec.wins = (rec.wins || 0) + 1;
    rec.trophies = (rec.trophies || 0) + 40;
    const clan = findClan(rec.clanId);
    if (clan) clan.trophies = (clan.trophies || 0) + 40;
    w.attacks.push({ by: rec.username, clan: rec.clanId, points: pts, at: Date.now() });
    saveWars(wars); savePlayers(players); saveClans(clans);
    return ok(res, { war: w, points: pts });
  }

  /* ==== فقط مالک ==== */
  if (p.startsWith('/api/owner/')) {
    if (session.role !== 'owner') return fail(res, 403, 'فقط مالک میتواند وارد این بخش شود.');

    if (p === '/api/owner/players' && method === 'GET') {
      return ok(res, { players: players.map(publicPlayer) });
    }
    const pdetails = /^\/api\/owner\/player\/([^/]+)$/.exec(p);
    if (pdetails) {
      const rec = findPlayer(pdetails[1]);
      if (!rec) return fail(res, 404, 'بازیکن پیدا نشد.');
      if (method === 'GET') return ok(res, { player: publicPlayer(rec) });
      if (method === 'POST') {
        const patch = body.patch || {};
        if (patch.username) rec.username = cleanName(patch.username) || rec.username;
        if (patch.password) {
          rec.salt = makeSalt();
          rec.passwordHash = hashPass(patch.password, rec.salt);
          dropSessions(rec.id);
        }
        if (patch.role === 'player' || patch.role === 'owner') rec.role = patch.role;
        if (patch.banned === true || patch.banned === false) {
          rec.banned = !!patch.banned;
          rec.bannedAt = rec.banned ? Date.now() : null;
          if (rec.banned) dropSessions(rec.id);
        }
        if (patch.clanId === null || patch.clanId === '') rec.clanId = null;
        else if (patch.clanId && findClan(patch.clanId)) rec.clanId = patch.clanId;
        if (patch.trophies != null) rec.trophies = Math.max(0, Math.round(Number(patch.trophies) || 0));
        if (patch.wins != null) rec.wins = Math.max(0, Math.round(Number(patch.wins) || 0));
        if (patch.warScore != null) rec.warScore = Math.max(0, Math.round(Number(patch.warScore) || 0));
        if (patch.clearGame === true) rec.game = {};
        if (patch.game && typeof patch.game === 'object') {
          if (patch.replaceGame === true) {
            rec.game = patch.game;
          } else {
            const g = Object.assign({}, rec.game || {}, patch.game);
            if (patch.game.profile) g.profile = Object.assign({}, (rec.game || {}).profile || {}, patch.game.profile);
            if (patch.game.stats) g.stats = Object.assign({}, (rec.game || {}).stats || {}, patch.game.stats);
            rec.game = g;
          }
        }
        rec.updatedAt = Date.now(); savePlayers(players);
        return ok(res, { player: publicPlayer(rec) });
      }
      if (method === 'DELETE') {
        dropSessions(rec.id);
        players = players.filter(x => x !== rec);
        clans.forEach(c => {
          c.members = c.members.filter(id => id !== rec.id);
          if (c.leaderId === rec.id && c.members.length) c.leaderId = c.members[0];
        });
        clans = clans.filter(c => c.members.length);
        savePlayers(players); saveClans(clans);
        return ok(res);
      }
    }
    if (p === '/api/owner/clans' && method === 'GET') return ok(res, { clans: clans.map(publicClan) });
    const oc = /^\/api\/owner\/clan\/([^/]+)$/.exec(p);
    if (oc && method === 'POST') {
      const c = findClan(oc[1]);
      if (!c) return fail(res, 404, 'قبیله پیدا نشد.');
      if (body.name) c.name = cleanText(body.name, 30);
      if (body.tag) c.tag = cleanText(body.tag, 8).toUpperCase().replace(/\s/g, '');
      if (body.leaderId && c.members.includes(body.leaderId)) c.leaderId = body.leaderId;
      saveClans(clans); return ok(res, { clan: publicClan(c) });
    }
    if (p === '/api/owner/war/start' && method === 'POST') {
      const a = findClan(body.clanA), b = findClan(body.clanB);
      if (!a || !b || a.id === b.id) return fail(res, 400, 'دو قبیلهٔ متفاوت لازم است.');
      const hours = Math.max(1, Math.min(168, Number(body.hours) || 24));
      const existing = activeWar();
      if (existing) existing.status = 'ended';
      const w = {
        id: uid(), clanA: a.id, clanB: b.id, scores: { A: 0, B: 0 },
        startsAt: Date.now(), endsAt: Date.now() + hours * 3600 * 1000,
        attacks: [], status: 'active'
      };
      wars.push(w); saveWars(wars);
      return ok(res, { war: w });
    }
    if (p === '/api/owner/war/end' && method === 'POST') {
      const w = activeWar();
      if (!w) return fail(res, 400, 'جنگ فعالی وجود ندارد.');
      w.status = 'ended'; w.endedAt = Date.now();
      const a = findClan(w.clanA), b = findClan(w.clanB);
      let winner = null;
      if (w.scores.A > w.scores.B) winner = a;
      else if (w.scores.B > w.scores.A) winner = b;
      if (a) { if (winner === a) a.warWins++; else a.warLosses++; }
      if (b) { if (winner === b) b.warWins++; else b.warLosses++; }
      const reward = winner ? 250 : 80;
      [a, b].forEach(c => {
        if (!c) return;
        c.members.forEach(id => {
          const rec = findPlayer(id);
          if (!rec) return;
          if (!rec.game) rec.game = {};
          if (!rec.game.profile) rec.game.profile = { name: rec.username, coins: 0, level: 1, xp: 0 };
          rec.game.profile.coins = (rec.game.profile.coins || 0) + (c === winner ? reward : Math.floor(reward / 3));
        });
      });
      history.unshift(Object.assign({}, w, { winner: winner ? winner.id : null }));
      history = history.slice(0, 30);
      saveWars(wars); saveClans(clans); savePlayers(players); saveHistory(history);
      return ok(res, { war: w, winner: winner ? publicClan(winner) : null });
    }
    if (p === '/api/owner/history' && method === 'GET') return ok(res, { history });
    if (p === '/api/owner/stats' && method === 'GET') {
      return ok(res, { players: players.length, clans: clans.length, sessions: sessions.size, activeWar: !!activeWar(), chat: chat.length, dataDir: 'data/' });
    }
    if (p === '/api/owner/account/create' && method === 'POST') {
      const username = cleanName(body.username);
      const pass = String(body.password || '');
      if (username.length < 3) return fail(res, 400, 'نام کاربری حداقل ۳ حرف باشد.');
      if (pass.length < 4) return fail(res, 400, 'رمز عبور حداقل ۴ حرف باشد.');
      if (username === owner.username || players.some(x => x.username === username)) return fail(res, 409, 'این نام کاربری وجود دارد.');
      const rec = makePlayerRecord(username, pass, { coins: body.coins, game: body.game, role: body.role });
      players.push(rec); savePlayers(players);
      return ok(res, { player: publicPlayer(rec) });
    }
    if (p === '/api/owner/export' && method === 'GET') {
      return ok(res, {
        export: {
          format: 'zirzamin-backup', version: 1, exportedAt: Date.now(),
          owner: { username: owner.username, role: 'owner', createdAt: owner.createdAt },
          players, clans, wars, history, chat, skins, content,
          stats: { players: players.length, clans: clans.length, sessions: sessions.size, activeWar: !!activeWar(), chat: chat.length, skins: skins.length, news: content.news.length }
        }
      });
    }
    if (p === '/api/owner/bulk' && method === 'POST') {
      const ids = (Array.isArray(body.ids) ? body.ids : []).slice(0, 250).map(String);
      const action = String(body.action || '');
      const amount = Math.abs(Math.round(Number(body.amount) || 0));
      const deleted = [];
      let affected = 0;
      for (const id of ids) {
        const rec = findPlayer(id);
        if (!rec) continue;
        if (action === 'delete') { deleted.push(rec.id); affected++; continue; }
        if (action === 'ban' || action === 'unban') {
          rec.banned = action === 'ban';
          rec.bannedAt = rec.banned ? Date.now() : null;
          if (rec.banned) dropSessions(rec.id);
          affected++; continue;
        }
        if (action === 'grantCoins' || action === 'grantTrophies' || action === 'grantWarScore') {
          if (!rec.game) rec.game = {};
          if (action === 'grantCoins') {
            if (!rec.game.profile) rec.game.profile = { name: rec.username, coins: 0, level: 1, xp: 0 };
            rec.game.profile.coins = Math.max(0, (Number(rec.game.profile.coins) || 0) + amount);
          }
          if (action === 'grantTrophies') rec.trophies = Math.max(0, (Number(rec.trophies) || 0) + amount);
          if (action === 'grantWarScore') rec.warScore = Math.max(0, (Number(rec.warScore) || 0) + amount);
          affected++; continue;
        }
      }
      if (deleted.length) {
        players = players.filter(x => !deleted.includes(x.id));
        clans.forEach(c => {
          c.members = c.members.filter(id => !deleted.includes(id));
          if (c.leaderId && deleted.includes(c.leaderId) && c.members.length) c.leaderId = c.members[0];
        });
        clans = clans.filter(c => c.members.length);
      }
      if (affected || deleted.length) {
        players.forEach(x => { if (ids.includes(x.id)) x.updatedAt = Date.now(); });
        savePlayers(players); saveClans(clans); saveWars(wars); saveHistory(history); saveChat(chat);
      }
      return ok(res, { affected, deleted: deleted.length });
    }
    if (p === '/api/owner/chat' && method === 'GET') return ok(res, { list: chat });
    if (p === '/api/owner/chat' && method === 'DELETE') {
      chat = []; saveChat(chat);
      return ok(res);
    }

    /* ==== اسکینها ==== */
    if (p === '/api/owner/skins' && method === 'GET') {
      return ok(res, { skins: skins.map(publicSkin) });
    }
    if (p === '/api/owner/skins' && method === 'POST') {
      const name = cleanText(body.name, 30);
      if (!name) return fail(res, 400, 'نام اسکین لازم است.');
      const mime = String(body.mime || '').toLowerCase();
      const type = IMAGE_TYPES[mime];
      if (!type) return fail(res, 400, 'فرمت تصویر نامعتبر است (jpg / png / gif / webp).');
      let data = String(body.data || '');
      if (/^data:/i.test(data)) {
        const comma = data.indexOf(',');
        data = comma >= 0 ? data.slice(comma + 1) : '';
      }
      if (!data || data.length > 1600000 || !/^[A-Za-z0-9+/=\s]+$/.test(data)) {
        return fail(res, 400, 'دادهٔ تصویر نامعتبر است.');
      }
      let buf;
      try { buf = Buffer.from(data.replace(/\s/g, ''), 'base64'); }
      catch (e) { return fail(res, 400, 'دادهٔ تصویر نامعتبر است.'); }
      if (!buf.length || buf.length > 1200 * 1024) {
        return fail(res, 400, 'حجم تصویر خیلی زیاد است (حداکثر ۱.۲ مگابایت).');
      }
      if (!type.magic(buf)) return fail(res, 400, 'محتوای فایل با فرمت اعلامشده مطابقت ندارد.');
      let id = String(body.id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
      if (id.length < 2 || skins.some(s => s.id === id)) id = 'skin-' + crypto.randomBytes(5).toString('hex');
      const fileName = id + '.' + type.ext;
      fs.writeFileSync(path.join(PICS, fileName), buf);
      const accent = /^#[0-9a-f]{6}$/i.test(String(body.accent || '')) ? body.accent : '#6d7cff';
      const rec = {
        id, name, file: 'pics/' + fileName, accent,
        desc: cleanText(body.desc, 140),
        price: Math.max(0, Math.min(100000, Math.round(Number(body.price) || 0))),
        mime, size: buf.length, createdAt: Date.now()
      };
      skins.unshift(rec); saveSkins(skins);
      return ok(res, { skin: publicSkin(rec) });
    }
    const skinDel = /^\/api\/owner\/skins\/([^/]+)$/.exec(p);
    if (skinDel && method === 'DELETE') {
      const id = skinDel[1].replace(/[^a-zA-Z0-9_-]/g, '');
      const rec = skins.find(s => s.id === id);
      if (!rec) return fail(res, 404, 'اسکین پیدا نشد.');
      skins = skins.filter(s => s !== rec); saveSkins(skins);
      const full = path.resolve(ROOT, '.' + rec.file);
      if (full.startsWith(PICS + path.sep) && fs.existsSync(full)) {
        try { fs.unlinkSync(full); } catch (e) { }
      }
      return ok(res);
    }

    /* ==== بنر تبلیغاتی و اخبار ==== */
    if (p === '/api/owner/content/banner' && method === 'POST') {
      const tone = String(body.tone || 'blue');
      content.banner = {
        enabled: body.enabled === true || body.enabled === 1 || body.enabled === 'true' || body.enabled === 'on',
        title: cleanText(body.title, 70),
        text: cleanText(body.text, 180),
        cta: cleanText(body.cta, 30),
        href: safeHref(body.href) || '#home',
        tone: ['blue', 'teal', 'amber', 'purple', 'red'].indexOf(tone) >= 0 ? tone : 'blue',
        updatedAt: Date.now()
      };
      saveContent(content);
      return ok(res, { banner: content.banner });
    }
    if (p === '/api/owner/content/news' && method === 'POST') {
      const title = cleanText(body.title, 90);
      const text = cleanText(body.text, 700);
      if (!title || !text) return fail(res, 400, 'عنوان و متن خبر لازم است.');
      const item = {
        id: 'news-' + crypto.randomBytes(6).toString('hex'),
        title, text,
        tag: cleanText(body.tag, 24) || 'اطلاعیه',
        createdAt: Date.now()
      };
      content.news.unshift(item);
      content.news = content.news.slice(0, 50);
      saveContent(content);
      return ok(res, { item });
    }
    const newsDel = /^\/api\/owner\/content\/news\/([^/]+)$/.exec(p);
    if (newsDel && method === 'DELETE') {
      const before = content.news.length;
      content.news = content.news.filter(n => n.id !== newsDel[1]);
      if (content.news.length === before) return fail(res, 404, 'خبر پیدا نشد.');
      saveContent(content);
      return ok(res);
    }
  }

  return fail(res, 404, 'مسیر API پیدا نشد.');
}

/* ---------- ???? / ????? ---------- */
function handler(req, res) {
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch (e) { res.writeHead(400); res.end('bad request'); return; }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
    });
    res.end(); return;
  }
  if (url.pathname.startsWith('/api/')) {
    return handleAPI(req, res, url).catch(err => {
      console.error(err);
      if (!res.headersSent) fail(res, 500, '???? ????: ' + err.message);
    });
  }
  // On Vercel static files are served by the platform; locally we serve them.
  if (IS_VERCEL) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: 'not found' }));
    return;
  }
  serveStatic(req, res, url.pathname);
}

module.exports = { handler, ROOT, DATA, IS_VERCEL };
