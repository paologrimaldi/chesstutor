import { finished, stockfish, winChance, type Line } from "./engine";
import { getDb } from "./db";
import { positionKey, toMove } from "./position";
import { phaseOf, themeOf } from "./themes";
import type { EngineLine, MomentFacts } from "./types";
import type { Slip } from "./repertoire";

// Opening positions come up again and again, for every player, so what Stockfish says about them is kept.

const NODES = 300_000;

async function remember<T>(key: string, work: () => Promise<T>): Promise<T> {
  const db = await getDb();
  const [row] = await db.query(`select value from engine_cache where key = $1`, [key]);
  if (row) return row.value as T;
  const value = await work();
  await db.query(`insert into engine_cache (key, value) values ($1, $2) on conflict (key) do nothing`, [key, JSON.stringify(value)]);
  return value;
}

const toLine = (l: Line): EngineLine => ({ moves: l.moves.slice(0, 12), cp: l.cp, mate: l.mate, win: Math.round(winChance(l) * 10) / 10 });

/** The three best moves, scored for the side to move. Empty when the game is over. */
export function bestLines(fen: string): Promise<EngineLine[]> {
  if (finished(fen)) return Promise.resolve([]);
  return remember(`lines ${NODES} ${positionKey(fen)}`, async () => (await stockfish(fen, { nodes: NODES, multipv: 3 })).map(toLine));
}

/** The facts behind a repeated opening mistake, in the same form as a mistake from a game. Null when a closer look finds it harmless. */
export async function studySlip(slip: Slip, after: string, opening: string): Promise<MomentFacts | null> {
  const [better, replies] = await Promise.all([bestLines(slip.fen), bestLines(after)]);
  const end = finished(after);
  if (!better.length || (!replies.length && !end)) return null;
  const flip = (l: EngineLine): EngineLine => ({ moves: l.moves, cp: l.cp === null ? null : -l.cp, mate: l.mate === null ? null : -l.mate, win: Math.round((100 - l.win) * 10) / 10 });
  const refutation: EngineLine = end ? { moves: [], cp: end.cp, mate: end.mate, win: end.mate === 0 ? 100 : 50 } : flip(replies[0]);
  const good = better.filter((l) => l.moves[0] !== slip.played && l.win - refutation.win >= 2);
  if (!good.length || good[0].win - refutation.win < 4) return null;
  const fact = {
    ply: slip.ply, side: toMove(slip.fen), fenBefore: slip.fen, previousMove: slip.path.at(-1) ?? null, played: slip.played,
    winBefore: good[0].win, winAfter: refutation.win, better: good, refutation, opening, humanMoves: null,
    phase: phaseOf(slip.fen, slip.ply), clock: null,
  };
  return { ...fact, theme: themeOf(fact) };
}
