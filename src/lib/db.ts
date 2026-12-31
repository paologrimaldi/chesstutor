import { mkdirSync } from "node:fs";
import path from "node:path";
import { env } from "./env";
import { RULES, themeOf } from "./themes";

type Row = Record<string, any>;
export type Db = { query: (sql: string, params?: unknown[]) => Promise<Row[]> };

const SCHEMA = [
  `create table if not exists players (
    id text primary key, name text not null, chesscom text, lichess text, created_at timestamptz not null default now())`,
  `create table if not exists games (
    id text primary key, player_id text not null references players(id) on delete cascade,
    source text not null, white text not null, black text not null, white_elo int, black_elo int, result text not null,
    played_at timestamptz, speed text, opening text, pgn text not null, side text not null, graph jsonb,
    failed boolean not null default false, created_at timestamptz not null default now())`,
  `create index if not exists games_player on games(player_id)`,
  `create table if not exists moments (
    id text primary key, game_id text not null references games(id) on delete cascade, ply int not null,
    theme text not null, facts jsonb not null, explanation jsonb)`,
  `create index if not exists moments_game on moments(game_id)`,
  `create table if not exists notes (
    player_id text not null references players(id) on delete cascade, theme text not null, note jsonb not null,
    primary key (player_id, theme))`,
  `create table if not exists chat (
    id bigserial primary key, moment_id text not null references moments(id) on delete cascade,
    entries jsonb not null, api jsonb not null)`,
  `create table if not exists usage (
    id bigserial primary key, at timestamptz not null default now(), model text not null, purpose text not null,
    input int not null, output int not null, cache_read int not null, cache_write int not null, cost_usd double precision not null)`,
  `create table if not exists engine_cache (key text primary key, value jsonb not null)`,
  `alter table players add column if not exists speeds text not null default 'blitz,rapid,daily'`,
  `alter table moments add column if not exists rules int not null default 1`,
  `alter table moments add column if not exists study jsonb`,
  `alter table games add column if not exists live jsonb`,
];

async function open(): Promise<Db> {
  let db: Db;
  if (env.databaseUrl) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: env.databaseUrl });
    db = { query: async (sql, params) => (await pool.query(sql, params as any[])).rows };
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = path.resolve(env.dataDir, "db");
    mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    db = { query: async (sql, params) => (await lite.query<Row>(sql, params as any[])).rows };
  }
  for (const statement of SCHEMA) await db.query(statement);
  await rename(db);
  return db;
}

/** Names stored mistakes again after the naming rules change. The engine's work is kept. */
async function rename(db: Db) {
  const old = await db.query(`select m.id, m.theme, m.facts, g.player_id from moments m join games g on g.id = m.game_id where m.rules < $1`, [RULES]);
  for (const r of old) {
    const theme = themeOf(r.facts);
    if (theme !== r.theme) await db.query(`delete from notes where player_id = $1 and theme in ($2, $3)`, [r.player_id, r.theme, theme]);
    await db.query(`update moments set theme = $2, facts = $3, rules = $4 where id = $1`, [r.id, theme, JSON.stringify({ ...r.facts, theme }), RULES]);
  }
}

const g = globalThis as unknown as { __tutorDb?: Promise<Db> };
export function getDb(): Promise<Db> {
  if (!g.__tutorDb) {
    g.__tutorDb = open();
    g.__tutorDb.catch(() => { g.__tutorDb = undefined; });
  }
  return g.__tutorDb;
}
