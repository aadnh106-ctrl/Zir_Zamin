'use strict';

const crypto = require('node:crypto');
const { query, withTransaction } = require('./db');

const now = () => Date.now();
const uid = () => crypto.randomBytes(9).toString('hex');

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    clanId: row.clan_id || null,
    trophies: Number(row.trophies) || 0,
    wins: Number(row.wins) || 0,
    warScore: Number(row.war_score) || 0,
    banned: !!row.banned,
    bannedAt: row.banned_at == null ? null : Number(row.banned_at),
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
    lastSeen: row.last_seen == null ? null : Number(row.last_seen),
    game: row.game && typeof row.game === 'object' ? row.game : {},
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
    passwordAlgo: row.password_algo || 'scrypt',
  };
}

function publicPlayer(u) {
  if (!u) return null;
  return {
    id: u.id, username: u.username, role: u.role, clanId: u.clanId || null,
    trophies: u.trophies || 0, wins: u.wins || 0, warScore: u.warScore || 0,
    banned: !!u.banned, bannedAt: u.bannedAt || null,
    createdAt: u.createdAt, updatedAt: u.updatedAt, lastSeen: u.lastSeen || null,
    game: u.game || null,
  };
}

function mapClan(row, memberCount) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    tag: row.tag,
    leaderId: row.leader_id,
    members: Number(memberCount ?? row.member_count ?? 0),
    trophies: Number(row.trophies) || 0,
    warWins: Number(row.war_wins) || 0,
    warLosses: Number(row.war_losses) || 0,
    createdAt: Number(row.created_at) || 0,
  };
}

function mapWar(row) {
  if (!row) return null;
  return {
    id: row.id,
    clanA: row.clan_a,
    clanB: row.clan_b,
    scores: { A: Number(row.score_a) || 0, B: Number(row.score_b) || 0 },
    startsAt: Number(row.starts_at) || 0,
    endsAt: Number(row.ends_at) || 0,
    endedAt: row.ended_at == null ? null : Number(row.ended_at),
    status: row.status,
    winner: row.winner_id || null,
    attacks: Array.isArray(row.attacks) ? row.attacks : (row.attacks && typeof row.attacks === 'object' ? row.attacks : []),
  };
}

function mapChat(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    role: row.role,
    scope: row.scope,
    clanId: row.clan_id || null,
    text: row.text,
    at: Number(row.created_at) || 0,
  };
}

function mapSkin(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    file: row.blob_url || row.file, // prefer Blob URL
    accent: row.accent || '#6d7cff',
    desc: row.description || '',
    price: Number(row.price) || 0,
    mime: row.mime || null,
    size: Number(row.size) || 0,
    createdAt: Number(row.created_at) || 0,
    blobUrl: row.blob_url || null,
    blobPath: row.blob_path || null,
  };
}

function publicSkin(s) {
  if (!s) return null;
  return { id: s.id, name: s.name, file: s.file, accent: s.accent, desc: s.desc, price: s.price, mime: s.mime, size: s.size, createdAt: s.createdAt };
}

// --- Users ---
async function getUserById(id) {
  const r = await query('SELECT * FROM users WHERE id=$1', [id]);
  return mapUser(r.rows[0]);
}
async function getUserByUsernameLc(usernameLc) {
  const r = await query('SELECT * FROM users WHERE username_lc=$1', [usernameLc]);
  return mapUser(r.rows[0]);
}
async function getPublicUserById(id) {
  const u = await getUserById(id);
  return publicPlayer(u);
}
async function listPlayers() {
  const r = await query(`SELECT * FROM users WHERE role='player' ORDER BY created_at DESC`);
  return r.rows.map(mapUser);
}
async function countPlayers() {
  const r = await query(`SELECT COUNT(*)::int AS n FROM users WHERE role='player'`);
  return r.rows[0]?.n || 0;
}
async function createPlayer(record) {
  const r = await query(
    `INSERT INTO users (id,username,username_lc,role,password_hash,password_salt,password_algo,clan_id,trophies,wins,war_score,banned,banned_at,created_at,updated_at,last_seen,game)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb)
     RETURNING *`,
    [record.id, record.username, record.username.toLowerCase(), record.role || 'player', record.passwordHash, record.salt, 'scrypt', record.clanId || null,
     record.trophies || 0, record.wins || 0, record.warScore || 0, !!record.banned, record.bannedAt || null,
     record.createdAt || now(), record.updatedAt || now(), record.lastSeen || now(), JSON.stringify(record.game || {})]
  );
  return mapUser(r.rows[0]);
}
async function updateUser(id, patch) {
  const fields = [];
  const values = [];
  let i = 1;
  const add = (col, val) => { fields.push(`${col}=$${i++}`); values.push(val); };
  if (patch.username !== undefined) { add('username', patch.username); add('username_lc', String(patch.username).toLowerCase()); }
  if (patch.passwordHash !== undefined) { add('password_hash', patch.passwordHash); add('password_salt', patch.passwordSalt); add('password_algo', 'scrypt'); }
  if (patch.role !== undefined) add('role', patch.role);
  if (patch.clanId !== undefined) add('clan_id', patch.clanId);
  if (patch.trophies !== undefined) add('trophies', patch.trophies);
  if (patch.wins !== undefined) add('wins', patch.wins);
  if (patch.warScore !== undefined) add('war_score', patch.warScore);
  if (patch.banned !== undefined) { add('banned', !!patch.banned); add('banned_at', patch.bannedAt ?? (patch.banned ? now() : null)); }
  if (patch.lastSeen !== undefined) add('last_seen', patch.lastSeen);
  if (patch.game !== undefined) add('game', JSON.stringify(patch.game || {}));
  add('updated_at', now());
  if (!fields.length) return getUserById(id);
  values.push(id);
  const r = await query(`UPDATE users SET ${fields.join(', ')} WHERE id=$${i} RETURNING *`, values);
  return mapUser(r.rows[0]);
}
async function deleteUser(id) {
  await query('DELETE FROM clan_members WHERE user_id=$1', [id]);
  await query('DELETE FROM sessions WHERE user_id=$1', [id]);
  await query('DELETE FROM users WHERE id=$1', [id]);
}
async function touchUserLastSeen(id) {
  await query('UPDATE users SET last_seen=$1 WHERE id=$2', [now(), id]);
}

// --- Sessions ---
async function createSession({ userId, role, tokenHash, expiresAt, ip, userAgent }) {
  const id = uid();
  await query(
    `INSERT INTO sessions (id, user_id, token_hash, role, created_at, expires_at, revoked_at, ip, user_agent)
     VALUES ($1,$2,$3,$4,$5,$6,NULL,$7,$8)`,
    [id, userId, tokenHash, role, now(), expiresAt, ip || null, userAgent || null]
  );
  return { id, userId, role, expiresAt };
}
async function findSessionByTokenHash(tokenHash) {
  const r = await query(
    `SELECT s.*, u.banned AS user_banned, u.username AS username
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at > $2
     LIMIT 1`,
    [tokenHash, now()]
  );
  const row = r.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    role: row.role,
    expiresAt: Number(row.expires_at),
    userBanned: !!row.user_banned,
    username: row.username,
  };
}
async function revokeSessionByTokenHash(tokenHash) {
  await query('UPDATE sessions SET revoked_at=$1 WHERE token_hash=$2 AND revoked_at IS NULL', [now(), tokenHash]);
}
async function revokeSessionsForUser(userId) {
  await query('UPDATE sessions SET revoked_at=$1 WHERE user_id=$2 AND revoked_at IS NULL', [now(), userId]);
}
async function cleanupSessions() {
  await query('DELETE FROM sessions WHERE expires_at < $1 OR revoked_at IS NOT NULL', [now() - 24 * 3600 * 1000]);
}

// --- Clans ---
async function listClans() {
  const r = await query(
    `SELECT c.*, COUNT(m.user_id)::int AS member_count
     FROM clans c LEFT JOIN clan_members m ON m.clan_id=c.id
     GROUP BY c.id ORDER BY c.trophies DESC, c.created_at DESC`
  );
  return r.rows.map(row => mapClan(row, row.member_count));
}
async function getClanById(id) {
  const r = await query(
    `SELECT c.*, COUNT(m.user_id)::int AS member_count
     FROM clans c LEFT JOIN clan_members m ON m.clan_id=c.id
     WHERE c.id=$1 GROUP BY c.id`, [id]
  );
  return mapClan(r.rows[0], r.rows[0]?.member_count);
}
async function getClanByIdRaw(id) {
  const r = await query('SELECT * FROM clans WHERE id=$1', [id]);
  return r.rows[0] || null;
}
async function getClanMembers(clanId) {
  const r = await query(
    `SELECT u.id, u.username, u.trophies, u.wins, u.war_score, u.role, u.game
     FROM clan_members m JOIN users u ON u.id=m.user_id
     WHERE m.clan_id=$1 ORDER BY u.trophies DESC`, [clanId]
  );
  return r.rows.map(row => ({
    id: row.id,
    username: row.username,
    trophies: Number(row.trophies) || 0,
    wins: Number(row.wins) || 0,
    warScore: Number(row.war_score) || 0,
    role: row.role,
    game: row.game || {},
  }));
}
async function clanNameOrTagExists(nameLc, tag) {
  const r = await query('SELECT id FROM clans WHERE name_lc=$1 OR tag=$2 LIMIT 1', [nameLc, tag]);
  return !!r.rows[0];
}
async function createClan({ id, name, tag, leaderId, createdAt }) {
  return withTransaction(async (c) => {
    await c.query(
      `INSERT INTO clans (id,name,name_lc,tag,leader_id,trophies,war_wins,war_losses,created_at)
       VALUES ($1,$2,$3,$4,$5,0,0,0,$6)`,
      [id, name, name.toLowerCase(), tag, leaderId, createdAt]
    );
    await c.query('INSERT INTO clan_members (clan_id,user_id,joined_at) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING', [id, leaderId, createdAt]);
    await c.query('UPDATE users SET clan_id=$1, updated_at=$2 WHERE id=$3', [id, createdAt, leaderId]);
    return getClanById(id);
  });
}
async function joinClan({ clanId, userId }) {
  return withTransaction(async (c) => {
    const clan = await c.query('SELECT * FROM clans WHERE id=$1 FOR UPDATE', [clanId]);
    if (!clan.rows[0]) return { error: '??? ???? ???.' };
    const count = await c.query('SELECT COUNT(*)::int AS n FROM clan_members WHERE clan_id=$1', [clanId]);
    if ((count.rows[0]?.n || 0) >= 30) return { error: '??? ?? ??? (?????? ?? ???).' };
    const user = await c.query('SELECT id, clan_id, trophies FROM users WHERE id=$1 FOR UPDATE', [userId]);
    if (!user.rows[0]) return { error: '????? ???? ???.' };
    if (user.rows[0].clan_id) return { error: '??? ???? ?? ??? ???? ???? ???.' };
    await c.query('INSERT INTO clan_members (clan_id,user_id,joined_at) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING', [clanId, userId, now()]);
    await c.query('UPDATE users SET clan_id=$1, updated_at=$2 WHERE id=$3', [clanId, now(), userId]);
    await c.query('UPDATE clans SET trophies = trophies + $1 WHERE id=$2', [Number(user.rows[0].trophies) || 0, clanId]);
    return { ok: true };
  });
}
async function leaveClan({ userId }) {
  return withTransaction(async (c) => {
    const user = await c.query('SELECT id, clan_id, trophies FROM users WHERE id=$1 FOR UPDATE', [userId]);
    if (!user.rows[0] || !user.rows[0].clan_id) return { error: '?? ?? ???? ?????.' };
    const clanId = user.rows[0].clan_id;
    const clan = await c.query('SELECT * FROM clans WHERE id=$1 FOR UPDATE', [clanId]);
    if (!clan.rows[0]) {
      await c.query('UPDATE users SET clan_id=NULL, updated_at=$1 WHERE id=$2', [now(), userId]);
      return { ok: true };
    }
    await c.query('DELETE FROM clan_members WHERE clan_id=$1 AND user_id=$2', [clanId, userId]);
    await c.query('UPDATE users SET clan_id=NULL, updated_at=$1 WHERE id=$2', [now(), userId]);
    await c.query('UPDATE clans SET trophies = GREATEST(0, trophies - $1) WHERE id=$2', [Number(user.rows[0].trophies) || 0, clanId]);
    const members = await c.query('SELECT user_id FROM clan_members WHERE clan_id=$1 ORDER BY joined_at ASC', [clanId]);
    if (members.rows.length === 0) {
      await c.query('DELETE FROM clans WHERE id=$1', [clanId]);
    } else if (clan.rows[0].leader_id === userId) {
      await c.query('UPDATE clans SET leader_id=$1 WHERE id=$2', [members.rows[0].user_id, clanId]);
    }
    return { ok: true };
  });
}
async function updateClan(clanId, patch) {
  const fields = [];
  const values = [];
  let i = 1;
  const add = (col, val) => { fields.push(`${col}=$${i++}`); values.push(val); };
  if (patch.name !== undefined) { add('name', patch.name); add('name_lc', String(patch.name).toLowerCase()); }
  if (patch.tag !== undefined) add('tag', patch.tag);
  if (patch.leaderId !== undefined) add('leader_id', patch.leaderId);
  if (patch.trophies !== undefined) add('trophies', patch.trophies);
  if (patch.warWins !== undefined) add('war_wins', patch.warWins);
  if (patch.warLosses !== undefined) add('war_losses', patch.warLosses);
  if (!fields.length) return getClanById(clanId);
  values.push(clanId);
  await query(`UPDATE clans SET ${fields.join(', ')} WHERE id=$${i}`, values);
  return getClanById(clanId);
}

// --- Wars ---
async function getActiveWar() {
  const r = await query(`SELECT * FROM wars WHERE status='active' ORDER BY starts_at DESC LIMIT 1`);
  return mapWar(r.rows[0]);
}
async function getWarById(id) {
  const r = await query('SELECT * FROM wars WHERE id=$1', [id]);
  return mapWar(r.rows[0]);
}
async function listWarHistory() {
  const r = await query('SELECT * FROM war_history ORDER BY ended_at DESC NULLS LAST, starts_at DESC LIMIT 30');
  return r.rows.map(mapWar);
}
async function startWar({ id, clanA, clanB, hours }) {
  return withTransaction(async (c) => {
    await c.query(`UPDATE wars SET status='ended', ended_at=$1 WHERE status='active'`, [now()]);
    const startsAt = now();
    const endsAt = startsAt + hours * 3600 * 1000;
    await c.query(
      `INSERT INTO wars (id,clan_a,clan_b,score_a,score_b,starts_at,ends_at,ended_at,status,winner_id,attacks)
       VALUES ($1,$2,$3,0,0,$4,$5,NULL,'active',NULL,'[]'::jsonb)`,
      [id, clanA, clanB, startsAt, endsAt]
    );
    const r = await c.query('SELECT * FROM wars WHERE id=$1', [id]);
    return mapWar(r.rows[0]);
  });
}
async function attackWar({ userId, points }) {
  return withTransaction(async (c) => {
    const u = await c.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [userId]);
    const user = mapUser(u.rows[0]);
    if (!user) return { error: '????? ???? ???.', status: 404 };
    if (!user.clanId) return { error: '???? ???? ???? ??? ??? ????.', status: 400 };
    const w = await c.query(`SELECT * FROM wars WHERE status='active' ORDER BY starts_at DESC LIMIT 1 FOR UPDATE`);
    const war = w.rows[0];
    if (!war) return { error: '??? ??? ????? ???? ?????.', status: 400 };
    if (war.clan_a !== user.clanId && war.clan_b !== user.clanId) return { error: '??? ?? ?? ??? ??? ????.', status: 400 };
    if (Number(war.ends_at) < now()) return { error: '???? ??? ???? ???.', status: 400 };
    const pts = Math.max(1, Math.min(500, Math.round(Number(points) || 10)));
    const side = war.clan_a === user.clanId ? 'score_a' : 'score_b';
    const attacks = Array.isArray(war.attacks) ? war.attacks : [];
    attacks.push({ by: user.username, clan: user.clanId, points: pts, at: now() });
    const wr = await c.query(
      `UPDATE wars SET ${side} = ${side} + $1, attacks = $2::jsonb WHERE id=$3 RETURNING *`,
      [pts, JSON.stringify(attacks), war.id]
    );
    await c.query(
      `UPDATE users SET war_score = war_score + $1, wins = wins + 1, trophies = trophies + 40, updated_at=$2 WHERE id=$3`,
      [pts, now(), userId]
    );
    await c.query(`UPDATE clans SET trophies = trophies + 40 WHERE id=$1`, [user.clanId]);
    return { war: mapWar(wr.rows[0]), points: pts };
  });
}
async function endActiveWar() {
  return withTransaction(async (c) => {
    const w = await c.query(`SELECT * FROM wars WHERE status='active' ORDER BY starts_at DESC LIMIT 1 FOR UPDATE`);
    const war = w.rows[0];
    if (!war) return { error: '??? ????? ???? ?????.', status: 400 };
    const endedAt = now();
    const scoreA = Number(war.score_a) || 0;
    const scoreB = Number(war.score_b) || 0;
    let winnerId = null;
    if (scoreA > scoreB) winnerId = war.clan_a;
    else if (scoreB > scoreA) winnerId = war.clan_b;
    const wr = await c.query(
      `UPDATE wars SET status='ended', ended_at=$1, winner_id=$2 WHERE id=$3 RETURNING *`,
      [endedAt, winnerId, war.id]
    );
    const finalWar = mapWar(wr.rows[0]);

    // update clan stats
    for (const clanId of [war.clan_a, war.clan_b]) {
      if (!clanId) continue;
      const won = winnerId === clanId;
      const lost = winnerId && winnerId !== clanId;
      await c.query(
        `UPDATE clans SET war_wins = war_wins + $1, war_losses = war_losses + $2 WHERE id=$3`,
        [won ? 1 : 0, lost ? 1 : 0, clanId]
      );
    }

    // reward coins to members
    const reward = winnerId ? 250 : 80;
    for (const clanId of [war.clan_a, war.clan_b]) {
      if (!clanId) continue;
      const isWinner = winnerId === clanId;
      const amount = isWinner ? reward : Math.floor(reward / 3);
      const members = await c.query('SELECT user_id FROM clan_members WHERE clan_id=$1', [clanId]);
      for (const m of members.rows) {
        await c.query(
          `UPDATE users
           SET game = jsonb_set(
             jsonb_set(COALESCE(game,'{}'::jsonb), '{profile}', COALESCE(game->'profile','{}'::jsonb), true),
             '{profile,coins}',
             to_jsonb(GREATEST(0, COALESCE((game->'profile'->>'coins')::int, 0) + $1)),
             true
           ), updated_at=$2
           WHERE id=$3`,
          [amount, now(), m.user_id]
        );
      }
    }

    await c.query(
      `INSERT INTO war_history (id,clan_a,clan_b,score_a,score_b,starts_at,ends_at,ended_at,status,winner_id,attacks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ended',$9,$10::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [finalWar.id, finalWar.clanA, finalWar.clanB, finalWar.scores.A, finalWar.scores.B, finalWar.startsAt, finalWar.endsAt, finalWar.endedAt, winnerId, JSON.stringify(finalWar.attacks || [])]
    );
    // keep history bounded
    await c.query(`DELETE FROM war_history WHERE id IN (
      SELECT id FROM war_history ORDER BY ended_at DESC NULLS LAST, starts_at DESC OFFSET 30
    )`);

    return { war: finalWar, winnerId };
  });
}

// --- Chat ---
async function listChat({ scope, clanId, limit = 60 }) {
  limit = Math.min(100, Math.max(1, Number(limit) || 60));
  if (scope === 'clan') {
    const r = await query(
      `SELECT * FROM chat_messages WHERE scope='clan' AND ($1::text IS NULL OR clan_id=$1)
       ORDER BY created_at DESC LIMIT $2`,
      [clanId || null, limit]
    );
    return r.rows.map(mapChat).reverse();
  }
  const r = await query(
    `SELECT * FROM chat_messages WHERE scope='global' ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
  return r.rows.map(mapChat).reverse();
}
async function listChatAll() {
  const r = await query('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT 500');
  return r.rows.map(mapChat).reverse();
}
async function createChatMessage(msg) {
  const r = await query(
    `INSERT INTO chat_messages (id,user_id,username,role,scope,clan_id,text,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [msg.id, msg.userId, msg.username, msg.role, msg.scope, msg.clanId || null, msg.text, msg.at]
  );
  // bound chat table
  await query(`DELETE FROM chat_messages WHERE id IN (
    SELECT id FROM chat_messages ORDER BY created_at DESC OFFSET 500
  )`);
  return mapChat(r.rows[0]);
}
async function clearChat() {
  await query('DELETE FROM chat_messages');
}

// --- Skins ---
async function listSkins() {
  const r = await query('SELECT * FROM skins ORDER BY created_at DESC');
  return r.rows.map(mapSkin);
}
async function getSkinById(id) {
  const r = await query('SELECT * FROM skins WHERE id=$1', [id]);
  return mapSkin(r.rows[0]);
}
async function createSkin(s) {
  const r = await query(
    `INSERT INTO skins (id,name,file,accent,description,price,mime,size,created_at,blob_url,blob_path)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [s.id, s.name, s.file, s.accent || '#6d7cff', s.desc || '', s.price || 0, s.mime || null, s.size || 0, s.createdAt || now(), s.blobUrl || null, s.blobPath || null]
  );
  return mapSkin(r.rows[0]);
}
async function deleteSkin(id) {
  const r = await query('DELETE FROM skins WHERE id=$1 RETURNING *', [id]);
  return mapSkin(r.rows[0]);
}

// --- Content / News ---
async function getBanner() {
  const r = await query('SELECT * FROM site_banner WHERE id=1');
  const row = r.rows[0];
  if (!row) return { enabled: false, title: '', text: '', cta: '', href: '#home', tone: 'blue' };
  return { enabled: !!row.enabled, title: row.title || '', text: row.text || '', cta: row.cta || '', href: row.href || '#home', tone: row.tone || 'blue', updatedAt: row.updated_at == null ? null : Number(row.updated_at) };
}
async function updateBanner(b) {
  await query(
    `UPDATE site_banner SET enabled=$1,title=$2,text=$3,cta=$4,href=$5,tone=$6,updated_at=$7 WHERE id=1`,
    [!!b.enabled, b.title || '', b.text || '', b.cta || '', b.href || '#home', b.tone || 'blue', now()]
  );
  return getBanner();
}
async function listNews(limit = 50) {
  const r = await query('SELECT * FROM news_items ORDER BY created_at DESC LIMIT $1', [Math.min(100, Math.max(1, limit))]);
  return r.rows.map(row => ({ id: row.id, title: row.title, text: row.text, tag: row.tag || '???????', createdAt: Number(row.created_at) || 0 }));
}
async function createNews(item) {
  const r = await query(
    `INSERT INTO news_items (id,title,text,tag,created_at) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [item.id, item.title, item.text, item.tag || '???????', item.createdAt || now()]
  );
  const row = r.rows[0];
  return { id: row.id, title: row.title, text: row.text, tag: row.tag, createdAt: Number(row.created_at) };
}
async function deleteNews(id) {
  const r = await query('DELETE FROM news_items WHERE id=$1 RETURNING id', [id]);
  return r.rowCount > 0;
}

// --- Stats ---
async function getStats() {
  const [players, clans, wars, chat, skins, news] = await Promise.all([
    query(`SELECT COUNT(*)::int AS n FROM users WHERE role='player'`),
    query('SELECT COUNT(*)::int AS n FROM clans'),
    query(`SELECT COUNT(*)::int AS n FROM wars WHERE status='active'`),
    query('SELECT COUNT(*)::int AS n FROM chat_messages'),
    query('SELECT COUNT(*)::int AS n FROM skins'),
    query('SELECT COUNT(*)::int AS n FROM news_items'),
  ]);
  return {
    players: players.rows[0]?.n || 0,
    clans: clans.rows[0]?.n || 0,
    activeWar: (wars.rows[0]?.n || 0) > 0,
    chat: chat.rows[0]?.n || 0,
    skins: skins.rows[0]?.n || 0,
    news: news.rows[0]?.n || 0,
    sessions: 0,
  };
}

// --- Leaderboard ---
async function getLeaderboard(limit = 20) {
  const r = await query(
    `SELECT u.username, u.trophies, u.wins, c.tag AS clan_tag
     FROM users u LEFT JOIN clans c ON c.id = u.clan_id
     WHERE u.role='player' AND u.banned=false
     ORDER BY u.trophies DESC, u.wins DESC
     LIMIT $1`,
    [limit]
  );
  return r.rows.map(row => ({
    username: row.username,
    trophies: Number(row.trophies) || 0,
    wins: Number(row.wins) || 0,
    clan: row.clan_tag || '',
  }));
}

// --- Login attempts (DB-backed brute force protection) ---
async function getLoginAttempt(key) {
  const r = await query('SELECT * FROM login_attempts WHERE key=$1', [key]);
  return r.rows[0] || null;
}
async function recordLoginFailure(key, { windowMs, maxAttempts, blockMs }) {
  const n = now();
  const row = await getLoginAttempt(key);
  if (!row || (n - Number(row.window_start)) > windowMs) {
    await query(
      `INSERT INTO login_attempts (key,count,window_start,blocked_until)
       VALUES ($1,1,$2,0)
       ON CONFLICT (key) DO UPDATE SET count=1, window_start=$2, blocked_until=0`,
      [key, n]
    );
    return { blocked: false, count: 1 };
  }
  const count = Number(row.count) + 1;
  const blockedUntil = count >= maxAttempts ? n + blockMs : Number(row.blocked_until) || 0;
  await query('UPDATE login_attempts SET count=$1, blocked_until=$2 WHERE key=$3', [count, blockedUntil, key]);
  return { blocked: blockedUntil > n, count, blockedUntil };
}
async function clearLoginAttempts(key) {
  await query('DELETE FROM login_attempts WHERE key=$1', [key]);
}
async function isLoginBlocked(key) {
  const row = await getLoginAttempt(key);
  if (!row) return { blocked: false };
  const n = now();
  if (Number(row.blocked_until) > n) {
    return { blocked: true, retryAfterMs: Number(row.blocked_until) - n };
  }
  return { blocked: false };
}

module.exports = {
  uid, now,
  mapUser, publicPlayer, publicSkin, mapClan, mapWar,
  getUserById, getUserByUsernameLc, getPublicUserById, listPlayers, countPlayers, createPlayer, updateUser, deleteUser, touchUserLastSeen,
  createSession, findSessionByTokenHash, revokeSessionByTokenHash, revokeSessionsForUser, cleanupSessions,
  listClans, getClanById, getClanByIdRaw, getClanMembers, clanNameOrTagExists, createClan, joinClan, leaveClan, updateClan,
  getActiveWar, getWarById, listWarHistory, startWar, attackWar, endActiveWar,
  listChat, listChatAll, createChatMessage, clearChat,
  listSkins, getSkinById, createSkin, deleteSkin,
  getBanner, updateBanner, listNews, createNews, deleteNews,
  getStats, getLeaderboard,
  getLoginAttempt, recordLoginFailure, clearLoginAttempts, isLoginBlocked,
};
