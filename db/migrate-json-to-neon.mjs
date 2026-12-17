import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is required.');
  process.exit(1);
}

const sql = neon(DATABASE_URL);
const DATA = path.resolve(process.cwd(), 'data');

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8')); }
  catch { return fallback; }
}

const now = Date.now();
const owner = readJSON('owner.json', null);
const players = readJSON('players.json', []);
const clans = readJSON('clans.json', []);
const wars = readJSON('wars.json', []);
const history = readJSON('warHistory.json', []);
const chat = readJSON('chat.json', []);
const skins = readJSON('skins.json', []);
const content = readJSON('content.json', { banner: {}, news: [] });

function asInt(v, d = 0) { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : d; }
function asStr(v, d = '') { return typeof v === 'string' ? v : (v == null ? d : String(v)); }

async function upsertUser(u) {
  const username = asStr(u.username, '').trim();
  if (!username) return;
  const id = asStr(u.id, username.toLowerCase() === (owner?.username || '').toLowerCase() ? 'owner' : '');
  if (!id) return;
  const usernameLc = username.toLowerCase();
  const role = u.role === 'owner' ? 'owner' : 'player';
  await sql.query(
    `INSERT INTO users (id, username, username_lc, role, password_hash, password_salt, password_algo, clan_id, trophies, wins, war_score, banned, banned_at, created_at, updated_at, last_seen, game)
     VALUES ($1,$2,$3,$4,$5,$6,'scrypt',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       username=EXCLUDED.username, username_lc=EXCLUDED.username_lc, role=EXCLUDED.role,
       password_hash=EXCLUDED.password_hash, password_salt=EXCLUDED.password_salt, password_algo=EXCLUDED.password_algo,
       clan_id=EXCLUDED.clan_id, trophies=EXCLUDED.trophies, wins=EXCLUDED.wins, war_score=EXCLUDED.war_score,
       banned=EXCLUDED.banned, banned_at=EXCLUDED.banned_at, updated_at=EXCLUDED.updated_at,
       last_seen=EXCLUDED.last_seen, game=EXCLUDED.game`,
    [
      id, username, usernameLc, role,
      asStr(u.passwordHash || u.password_hash, ''),
      asStr(u.salt || u.password_salt, ''),
      u.clanId || null,
      asInt(u.trophies), asInt(u.wins), asInt(u.warScore),
      !!u.banned, u.bannedAt ?? null,
      asInt(u.createdAt, now), asInt(u.updatedAt, now), asInt(u.lastSeen, null),
      JSON.stringify(u.game && typeof u.game === 'object' ? u.game : {})
    ]
  );
}

// Owner
if (owner && owner.username) {
  await upsertUser({ ...owner, id: 'owner', role: 'owner', trophies: 0, wins: 0, warScore: 0, banned: false, game: owner.game || {} });
  console.log('Imported owner:', owner.username);
}

// Players
let pCount = 0;
for (const p of Array.isArray(players) ? players : []) {
  if (!p || !p.username || !p.id) continue;
  await upsertUser(p);
  pCount++;
}
console.log('Imported players:', pCount);

// Clans
let cCount = 0;
for (const c of Array.isArray(clans) ? clans : []) {
  if (!c || !c.id) continue;
  const name = asStr(c.name, 'clan');
  const tag = asStr(c.tag, 'TAG').toUpperCase();
  await sql.query(
    `INSERT INTO clans (id, name, name_lc, tag, leader_id, trophies, war_wins, war_losses, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, name_lc=EXCLUDED.name_lc, tag=EXCLUDED.tag,
       leader_id=EXCLUDED.leader_id, trophies=EXCLUDED.trophies, war_wins=EXCLUDED.war_wins,
       war_losses=EXCLUDED.war_losses, created_at=EXCLUDED.created_at`,
    [asStr(c.id), name, name.toLowerCase(), tag, asStr(c.leaderId, ''), asInt(c.trophies), asInt(c.warWins), asInt(c.warLosses), asInt(c.createdAt, now)]
  );
  const members = Array.isArray(c.members) ? c.members : [];
  for (const uid of members) {
    if (!uid) continue;
    await sql.query(
      `INSERT INTO clan_members (clan_id, user_id, joined_at) VALUES ($1,$2,$3)
       ON CONFLICT (user_id) DO UPDATE SET clan_id=EXCLUDED.clan_id`,
      [asStr(c.id), asStr(uid), asInt(c.createdAt, now)]
    ).catch(() => {}); // skip if user missing
  }
  cCount++;
}
console.log('Imported clans:', cCount);

// Wars
for (const w of Array.isArray(wars) ? wars : []) {
  if (!w || !w.id) continue;
  await sql.query(
    `INSERT INTO wars (id, clan_a, clan_b, score_a, score_b, starts_at, ends_at, ended_at, status, winner_id, attacks)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
     ON CONFLICT (id) DO UPDATE SET score_a=EXCLUDED.score_a, score_b=EXCLUDED.score_b, ended_at=EXCLUDED.ended_at,
       status=EXCLUDED.status, winner_id=EXCLUDED.winner_id, attacks=EXCLUDED.attacks`,
    [asStr(w.id), asStr(w.clanA), asStr(w.clanB), asInt(w.scores?.A), asInt(w.scores?.B), asInt(w.startsAt, now), asInt(w.endsAt, now), w.endedAt ?? null, asStr(w.status, 'ended'), w.winner || null, JSON.stringify(Array.isArray(w.attacks) ? w.attacks : [])]
  );
}
console.log('Imported wars:', Array.isArray(wars) ? wars.length : 0);

// War history
for (const w of Array.isArray(history) ? history : []) {
  if (!w || !w.id) continue;
  await sql.query(
    `INSERT INTO war_history (id, clan_a, clan_b, score_a, score_b, starts_at, ends_at, ended_at, status, winner_id, attacks)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [asStr(w.id), asStr(w.clanA), asStr(w.clanB), asInt(w.scores?.A), asInt(w.scores?.B), asInt(w.startsAt, now), asInt(w.endsAt, now), w.endedAt ?? null, asStr(w.status, 'ended'), w.winner || null, JSON.stringify(Array.isArray(w.attacks) ? w.attacks : [])]
  );
}
console.log('Imported war history:', Array.isArray(history) ? history.length : 0);

// Chat
let mCount = 0;
for (const m of Array.isArray(chat) ? chat : []) {
  if (!m || !m.id) continue;
  await sql.query(
    `INSERT INTO chat_messages (id, user_id, username, role, scope, clan_id, text, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (id) DO NOTHING`,
    [asStr(m.id), asStr(m.userId), asStr(m.username), asStr(m.role, 'player'), m.scope === 'clan' ? 'clan' : 'global', m.clanId || null, asStr(m.text).slice(0, 500), asInt(m.at, now)]
  );
  mCount++;
}
console.log('Imported chat:', mCount);

// Skins
for (const s of Array.isArray(skins) ? skins : []) {
  if (!s || !s.id) continue;
  await sql.query(
    `INSERT INTO skins (id, name, file, accent, description, price, mime, size, created_at, blob_url, blob_path)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, file=EXCLUDED.file, accent=EXCLUDED.accent,
       description=EXCLUDED.description, price=EXCLUDED.price, mime=EXCLUDED.mime, size=EXCLUDED.size,
       blob_url=COALESCE(EXCLUDED.blob_url, skins.blob_url), blob_path=COALESCE(EXCLUDED.blob_path, skins.blob_path)`,
    [asStr(s.id), asStr(s.name), asStr(s.file), asStr(s.accent, '#6d7cff'), asStr(s.desc || s.description, ''), asInt(s.price), s.mime || null, asInt(s.size), asInt(s.createdAt, now), s.blobUrl || s.blob_url || null, s.blobPath || s.blob_path || null]
  );
}
console.log('Imported skins:', Array.isArray(skins) ? skins.length : 0);

// Content
const banner = content && typeof content === 'object' ? (content.banner || {}) : {};
await sql.query(
  `INSERT INTO site_banner (id, enabled, title, text, cta, href, tone, updated_at)
   VALUES (1,$1,$2,$3,$4,$5,$6,$7)
   ON CONFLICT (id) DO UPDATE SET enabled=EXCLUDED.enabled, title=EXCLUDED.title, text=EXCLUDED.text,
     cta=EXCLUDED.cta, href=EXCLUDED.href, tone=EXCLUDED.tone, updated_at=EXCLUDED.updated_at`,
  [!!banner.enabled, asStr(banner.title, ''), asStr(banner.text, ''), asStr(banner.cta, ''), asStr(banner.href, '#home'), asStr(banner.tone, 'blue'), banner.updatedAt ?? null]
);
const news = content && Array.isArray(content.news) ? content.news : [];
for (const n of news) {
  if (!n || !n.id) continue;
  await sql.query(
    `INSERT INTO news_items (id, title, text, tag, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
    [asStr(n.id), asStr(n.title), asStr(n.text), asStr(n.tag, 'اعلامیه'), asInt(n.createdAt, now)]
  );
}
console.log('Imported news:', news.length);

console.log('JSON import complete.');
