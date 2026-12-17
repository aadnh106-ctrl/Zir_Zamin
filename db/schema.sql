-- Zir Zamin - Neon Postgres schema
-- Safe to run multiple times (IF NOT EXISTS / additive).

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL,
  username_lc   TEXT NOT NULL UNIQUE,
  role          TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player','owner')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_algo TEXT NOT NULL DEFAULT 'scrypt',
  clan_id       TEXT NULL,
  trophies      INTEGER NOT NULL DEFAULT 0,
  wins          INTEGER NOT NULL DEFAULT 0,
  war_score     INTEGER NOT NULL DEFAULT 0,
  banned        BOOLEAN NOT NULL DEFAULT FALSE,
  banned_at     BIGINT NULL,
  created_at    BIGINT NOT NULL,
  updated_at    BIGINT NOT NULL,
  last_seen     BIGINT NULL,
  game          JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_clan_id ON users(clan_id);
CREATE INDEX IF NOT EXISTS idx_users_trophies ON users(trophies DESC);
CREATE INDEX IF NOT EXISTS idx_users_banned ON users(banned);

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  role        TEXT NOT NULL CHECK (role IN ('player','owner')),
  created_at  BIGINT NOT NULL,
  expires_at  BIGINT NOT NULL,
  revoked_at  BIGINT NULL,
  ip          TEXT NULL,
  user_agent  TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);

CREATE TABLE IF NOT EXISTS clans (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  name_lc    TEXT NOT NULL UNIQUE,
  tag        TEXT NOT NULL UNIQUE,
  leader_id  TEXT NOT NULL,
  trophies   INTEGER NOT NULL DEFAULT 0,
  war_wins   INTEGER NOT NULL DEFAULT 0,
  war_losses INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS clan_members (
  clan_id  TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at BIGINT NOT NULL,
  PRIMARY KEY (clan_id, user_id),
  UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_clan_members_clan ON clan_members(clan_id);

CREATE TABLE IF NOT EXISTS wars (
  id        TEXT PRIMARY KEY,
  clan_a    TEXT NOT NULL,
  clan_b    TEXT NOT NULL,
  score_a   INTEGER NOT NULL DEFAULT 0,
  score_b   INTEGER NOT NULL DEFAULT 0,
  starts_at BIGINT NOT NULL,
  ends_at   BIGINT NOT NULL,
  ended_at  BIGINT NULL,
  status    TEXT NOT NULL CHECK (status IN ('active','ended')),
  winner_id TEXT NULL,
  attacks   JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_wars_status ON wars(status);
CREATE INDEX IF NOT EXISTS idx_wars_ends_at ON wars(ends_at DESC);

CREATE TABLE IF NOT EXISTS war_history (
  id        TEXT PRIMARY KEY,
  clan_a    TEXT NOT NULL,
  clan_b    TEXT NOT NULL,
  score_a   INTEGER NOT NULL DEFAULT 0,
  score_b   INTEGER NOT NULL DEFAULT 0,
  starts_at BIGINT NOT NULL,
  ends_at   BIGINT NOT NULL,
  ended_at  BIGINT NULL,
  status    TEXT NOT NULL DEFAULT 'ended',
  winner_id TEXT NULL,
  attacks   JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id        TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  username  TEXT NOT NULL,
  role      TEXT NOT NULL,
  scope     TEXT NOT NULL CHECK (scope IN ('global','clan')),
  clan_id   TEXT NULL,
  text      TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_scope_created ON chat_messages(scope, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_clan_created ON chat_messages(clan_id, created_at DESC);

CREATE TABLE IF NOT EXISTS skins (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  file       TEXT NOT NULL,
  accent     TEXT NOT NULL DEFAULT '#6d7cff',
  description TEXT NOT NULL DEFAULT '',
  price      INTEGER NOT NULL DEFAULT 0,
  mime       TEXT NULL,
  size       INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  blob_url   TEXT NULL,
  blob_path  TEXT NULL
);

CREATE TABLE IF NOT EXISTS site_banner (
  id         INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled    BOOLEAN NOT NULL DEFAULT FALSE,
  title      TEXT NOT NULL DEFAULT '',
  text       TEXT NOT NULL DEFAULT '',
  cta        TEXT NOT NULL DEFAULT '',
  href       TEXT NOT NULL DEFAULT '#home',
  tone       TEXT NOT NULL DEFAULT 'blue',
  updated_at BIGINT NULL
);

INSERT INTO site_banner (id, enabled, title, text, cta, href, tone, updated_at)
VALUES (1, FALSE, '', '', '', '#home', 'blue', NULL)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS news_items (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  text       TEXT NOT NULL,
  tag        TEXT NOT NULL DEFAULT 'اعلامیه',
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_news_created ON news_items(created_at DESC);

CREATE TABLE IF NOT EXISTS login_attempts (
  key         TEXT PRIMARY KEY,
  count       INTEGER NOT NULL DEFAULT 0,
  window_start BIGINT NOT NULL,
  blocked_until BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL DEFAULT 0,
  window_start BIGINT NOT NULL
);
