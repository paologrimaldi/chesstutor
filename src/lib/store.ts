import { randomBytes } from "node:crypto";
import { getDb } from "./db";
import type { NewGame } from "./importers";
import type { ChatEntry, Explanation, Game, Live, Moment, MomentFacts, PatternNote, Player, Portrait, Side, Speed, Study, Theme } from "./types";
import { speedNames } from "./types";
import { RULES } from "./themes";

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const q = async (sql: string, params: unknown[] = []) => (await getDb()).query(sql, params);

/** The speeds a player chose. PGN games without a speed always count. */
const chosen = async (playerId: string) => speedNames(((await q(`select speeds from players where id = $1`, [playerId]))[0]?.speeds ?? "").split(",").filter(Boolean) as Speed[]);
// Games against the tutor count once they are over.
const COUNTS = `(g.speed is null or g.speed = any($2::text[])) and g.live is null`;

const toGame = (r: any): Game => ({
  id: r.id, playerId: r.player_id, source: r.source, white: r.white, black: r.black, whiteElo: r.white_elo, blackElo: r.black_elo,
  result: r.result, playedAt: iso(r.played_at), speed: r.speed, opening: r.opening, pgn: r.pgn, side: r.side, graph: r.graph,
});
const toMoment = (r: any): Moment => ({ id: r.id, gameId: r.game_id, facts: r.facts, explanation: r.explanation, study: r.study ?? null });
const toPlayer = (r: any): Player => ({ id: r.id, name: r.name, chesscom: r.chesscom, lichess: r.lichess, speeds: r.speeds.split(",") });

// Players

export async function listPlayers() {
  const rows = await q(`select p.*, (select count(*)::int from games g where g.player_id = p.id) as games from players p order by created_at`);
  return rows.map((r) => ({ ...toPlayer(r), games: r.games as number }));
}
export async function getPlayer(id: string): Promise<Player | null> {
  const [r] = await q(`select * from players where id = $1`, [id]);
  return r ? toPlayer(r) : null;
}
/** Finds the player who already uses one of these usernames, or creates one. Fills in a missing username. */
export async function upsertPlayer(p: { name: string; chesscom: string | null; lichess: string | null }): Promise<Player> {
  const [found] = await q(
    `select * from players where ($1::text is not null and lower(chesscom) = lower($1)) or ($2::text is not null and lower(lichess) = lower($2)) order by created_at limit 1`,
    [p.chesscom, p.lichess]);
  if (found) {
    const [r] = await q(`update players set chesscom = coalesce(chesscom, $2), lichess = coalesce(lichess, $3) where id = $1 returning *`, [found.id, p.chesscom, p.lichess]);
    return toPlayer(r);
  }
  const [r] = await q(`insert into players (id, name, chesscom, lichess) values ($1,$2,$3,$4) returning *`,
    [randomBytes(8).toString("hex"), p.name, p.chesscom, p.lichess]);
  return toPlayer(r);
}

/** Adds a username to an existing player. Returns null when it is taken, or the player already has another one there. */
export async function attachAccount(id: string, a: { chesscom: string | null; lichess: string | null }): Promise<Player | null> {
  const [r] = await q(
    `update players p set chesscom = coalesce(p.chesscom, $2), lichess = coalesce(p.lichess, $3) where p.id = $1
       and ($2::text is null or p.chesscom is null or lower(p.chesscom) = lower($2)) and ($3::text is null or p.lichess is null or lower(p.lichess) = lower($3))
       and not exists (select 1 from players o where o.id <> p.id and (lower(o.chesscom) = lower($2) or lower(o.lichess) = lower($3))) returning *`, [id, a.chesscom, a.lichess]);
  return r ? toPlayer(r) : null;
}
export async function gamesBySource(playerId: string): Promise<Record<string, number>> {
  const rows = await q(`select source, count(*)::int as n from games where player_id = $1 group by source`, [playerId]);
  return Object.fromEntries(rows.map((r) => [r.source, r.n]));
}
export async function setSpeeds(id: string, speeds: Speed[]) {
  await q(`update players set speeds = $2 where id = $1`, [id, speeds.join(",")]);
}

// Games

export async function addGames(playerId: string, games: NewGame[]): Promise<number> {
  let added = 0;
  for (const x of games) {
    const rows = await q(
      `insert into games (id, player_id, source, white, black, white_elo, black_elo, result, played_at, speed, opening, pgn, side)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict (id) do nothing returning id`,
      [`${playerId}-${x.id}`, playerId, x.source, x.white, x.black, x.whiteElo, x.blackElo, x.result, x.playedAt, x.speed, x.opening, x.pgn, x.side]);
    added += rows.length;
  }
  return added;
}
export async function listGames(playerId: string) {
  const rows = await q(
    `select g.*, (select count(*)::int from moments m where m.game_id = g.id) as moments
     from games g where player_id = $1 and ${COUNTS} order by played_at desc nulls last, created_at desc`, [playerId, await chosen(playerId)]);
  return rows.map((r) => ({ ...toGame(r), moments: r.moments as number, failed: r.failed as boolean }));
}
export async function getGame(id: string): Promise<Game | null> {
  const [r] = await q(`select * from games where id = $1`, [id]);
  return r ? toGame(r) : null;
}
export async function nextUnscanned(playerId: string): Promise<Game | null> {
  const [r] = await q(`select * from games g where player_id = $1 and graph is null and not failed and ${COUNTS} order by played_at desc nulls last, created_at desc limit 1`, [playerId, await chosen(playerId)]);
  return r ? toGame(r) : null;
}
export async function scanCounts(playerId: string): Promise<{ done: number; total: number }> {
  const [r] = await q(`select count(*)::int as total, (count(*) filter (where graph is not null or failed))::int as done from games g where player_id = $1 and ${COUNTS}`, [playerId, await chosen(playerId)]);
  return { done: r.done, total: r.total };
}
export async function markFailed(id: string) {
  await q(`update games set failed = true where id = $1`, [id]);
}
export async function setSide(id: string, side: Side) {
  await q(`delete from moments where game_id = $1`, [id]);
  await q(`update games set side = $2, graph = null, failed = false where id = $1`, [id, side]);
}
export async function saveAnalysis(gameId: string, graph: number[], facts: MomentFacts[]) {
  await q(`delete from moments where game_id = $1`, [gameId]);
  for (const f of facts) {
    await q(`insert into moments (id, game_id, ply, theme, facts, rules) values ($1,$2,$3,$4,$5,$6)`, [`${gameId}-${f.ply}`, gameId, f.ply, f.theme, JSON.stringify(f), RULES]);
  }
  await q(`update games set graph = $2 where id = $1`, [gameId, JSON.stringify(graph)]);
}
/** Newest known rating of this player on a site. */
export async function latestRating(playerId: string, source: "chesscom" | "lichess"): Promise<number | null> {
  const elo = `case when side = 'white' then white_elo else black_elo end`;
  const [r] = await q(`select ${elo} as elo from games where player_id = $1 and source = $2 and (${elo}) is not null order by played_at desc nulls last limit 1`, [playerId, source]);
  return r?.elo ?? null;
}

// Games against the tutor

export async function createLive(x: Pick<Game, "id" | "playerId" | "side" | "white" | "black" | "whiteElo" | "blackElo">, live: Live) {
  await q(`insert into games (id, player_id, source, white, black, white_elo, black_elo, result, played_at, pgn, side, live) values ($1,$2,'tutor',$3,$4,$5,$6,'*',now(),'',$7,$8)`,
    [x.id, x.playerId, x.white, x.black, x.whiteElo, x.blackElo, x.side, JSON.stringify(live)]);
}
export async function getLive(id: string): Promise<{ game: Game; live: Live } | null> {
  const [r] = await q(`select * from games where id = $1 and live is not null`, [id]);
  return r ? { game: toGame(r), live: r.live } : null;
}
export async function saveLive(id: string, live: Live) {
  await q(`update games set live = $2 where id = $1`, [id, JSON.stringify(live)]);
}
export async function finishLive(id: string, x: { result: string; pgn: string; opening: string | null; graph: number[] }) {
  await q(`update games set live = null, result = $2, pgn = $3, opening = $4, graph = $5 where id = $1`, [id, x.result, x.pgn, x.opening, JSON.stringify(x.graph)]);
}
export async function deleteGame(id: string) {
  await q(`delete from games where id = $1`, [id]);
}
export async function listLive(): Promise<{ game: Game; live: Live }[]> {
  return (await q(`select * from games where live is not null order by played_at desc`)).map((r) => ({ game: toGame(r), live: r.live }));
}

// Moments

/** Adds one mistake. After a move is taken back, the same turn can hold several. */
export async function addMoment(gameId: string, f: MomentFacts): Promise<string> {
  const [{ n }] = await q(`select count(*)::int as n from moments where game_id = $1 and ply = $2`, [gameId, f.ply]);
  const id = `${gameId}-${f.ply}${n ? `-${n + 1}` : ""}`;
  await q(`insert into moments (id, game_id, ply, theme, facts, rules) values ($1,$2,$3,$4,$5,$6)`, [id, gameId, f.ply, f.theme, JSON.stringify(f), RULES]);
  return id;
}

export async function listMoments(gameId: string): Promise<Moment[]> {
  return (await q(`select * from moments where game_id = $1 order by ply, id`, [gameId])).map(toMoment);
}
export async function playerMoments(playerId: string): Promise<Moment[]> {
  return (await q(`select m.* from moments m join games g on g.id = m.game_id where g.player_id = $1 and ${COUNTS} order by g.played_at desc nulls last, m.ply`, [playerId, await chosen(playerId)])).map(toMoment);
}
export async function getMoment(id: string): Promise<Moment | null> {
  const [r] = await q(`select * from moments where id = $1`, [id]);
  return r ? toMoment(r) : null;
}
export async function saveExplanation(id: string, explanation: Explanation) {
  await q(`update moments set explanation = $2 where id = $1`, [id, JSON.stringify(explanation)]);
}
export async function saveStudy(id: string, study: Study) {
  await q(`update moments set study = $2 where id = $1`, [id, JSON.stringify(study)]);
}
/** How often each theme came up in the games that count for this player. */
export async function themeCounts(playerId: string): Promise<Record<string, number>> {
  const rows = await q(`select m.theme, count(*)::int as n from moments m join games g on g.id = m.game_id where g.player_id = $1 and ${COUNTS} group by m.theme`, [playerId, await chosen(playerId)]);
  return Object.fromEntries(rows.map((r) => [r.theme, r.n]));
}

// Notes and chat

export async function getNote(playerId: string, theme: Theme): Promise<PatternNote | null> {
  const [r] = await q(`select note from notes where player_id = $1 and theme = $2`, [playerId, theme]);
  return r?.note ?? null;
}
export async function saveNote(playerId: string, theme: Theme, note: PatternNote) {
  await q(`insert into notes (player_id, theme, note) values ($1,$2,$3) on conflict (player_id, theme) do update set note = excluded.note`, [playerId, theme, JSON.stringify(note)]);
}
// The portrait of a whole player is kept beside the notes, under a name no theme has.
const PORTRAIT = "portrait";
export async function getPortrait(playerId: string): Promise<Portrait | null> {
  const [r] = await q(`select note from notes where player_id = $1 and theme = $2`, [playerId, PORTRAIT]);
  return r?.note ?? null;
}
export async function savePortrait(playerId: string, portrait: Portrait) {
  await q(`insert into notes (player_id, theme, note) values ($1,$2,$3) on conflict (player_id, theme) do update set note = excluded.note`, [playerId, PORTRAIT, JSON.stringify(portrait)]);
}
export type ApiTurn = { role: "user" | "assistant"; content: any };
export async function getChat(momentId: string): Promise<{ entries: ChatEntry[]; api: ApiTurn[] }> {
  const rows = await q(`select entries, api from chat where moment_id = $1 order by id`, [momentId]);
  return { entries: rows.flatMap((r) => r.entries), api: rows.flatMap((r) => r.api) };
}
export async function appendChat(momentId: string, entries: ChatEntry[], api: ApiTurn[]) {
  await q(`insert into chat (moment_id, entries, api) values ($1,$2,$3)`, [momentId, JSON.stringify(entries), JSON.stringify(api)]);
}

// Spending

export async function addUsage(u: { model: string; purpose: string; input: number; output: number; cacheRead: number; cacheWrite: number; cost: number }) {
  await q(`insert into usage (model, purpose, input, output, cache_read, cache_write, cost_usd) values ($1,$2,$3,$4,$5,$6,$7)`,
    [u.model, u.purpose, u.input, u.output, u.cacheRead, u.cacheWrite, u.cost]);
}
export async function spentThisMonth(): Promise<number> {
  const [r] = await q(`select coalesce(sum(cost_usd), 0)::float8 as total from usage where at >= date_trunc('month', now())`);
  return r.total;
}
export async function retryFailed(playerId: string) {
  await q(`update games set failed = false where player_id = $1`, [playerId]);
}
