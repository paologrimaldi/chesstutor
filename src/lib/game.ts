import { randomBytes } from "node:crypto";
import { Chess } from "chess.js";
import { lichessScale, studyMove } from "./analyze";
import { finished, stockfishNow, winChance } from "./engine";
import { openingOf } from "./openings";
import { opponentMove } from "./opponent";
import { toMove } from "./position";
import { addMoment, createLive, deleteGame, finishLive, getChat, getLive, latestRating, listMoments, saveLive } from "./store";
import { TutorError } from "./tutor";
import type { Coaching, Game, Live, MoveMark, Player, PlayState, Side } from "./types";

// One game against the tutor. The server keeps the game and judges every move, so the engines never
// leave it. The tutor stops the game after a costly move, before it answers on the board.

const QUICK_NODES = 80_000;
/** A quick look that finds less than this is trusted; more than this gets a long look. */
const SUSPICIOUS = 6;
/** A mistake this large stops the game even when the player asked for big mistakes only. */
export const BIG = 15;

const boardOf = (sans: string[]) => {
  const board = new Chess();
  for (const s of sans) board.move(s);
  return board;
};
const resultOf = (board: Chess): string | null =>
  board.isCheckmate() ? (board.turn() === "w" ? "0-1" : "1-0") : board.isDraw() ? "1/2-1/2" : null;

async function judge(fen: string, side: Side): Promise<{ win: number; best: string | null }> {
  const end = finished(fen);
  const [top] = end ? [] : await stockfishNow(fen, { nodes: QUICK_NODES });
  const mover = end ? (end.mate === 0 ? 0 : 50) : top ? winChance(top) : 50;
  return { win: Math.round((toMove(fen) === side ? mover : 100 - mover) * 10) / 10, best: top?.moves[0] ?? null };
}

async function add(live: Live, side: Side, san: string, fen: string, mark: MoveMark | null = null) {
  const { win, best } = await judge(fen, side);
  live.sans.push(san);
  live.wins.push(win);
  live.bests.push(best);
  live.marks.push(mark);
  live.moments.push(null);
}

export async function ratingOf(player: Player): Promise<number | null> {
  const [lichess, chesscom] = [await latestRating(player.id, "lichess"), await latestRating(player.id, "chesscom")];
  return lichess || chesscom ? lichessScale(lichess, chesscom) : null;
}

export async function startGame(player: Player, x: { side: Side; level: number; coaching: Coaching }): Promise<string> {
  const id = `${player.id}-tutor-${randomBytes(8).toString("hex")}`;
  const elo = await ratingOf(player);
  const live: Live = { level: x.level, coaching: x.coaching, sans: [], wins: [], bests: [], marks: [], moments: [], paused: false };
  const first = await judge(new Chess().fen(), x.side);
  live.wins.push(first.win);
  live.bests.push(first.best);
  if (x.side === "black") await reply(live, x.side);
  const white = x.side === "white";
  await createLive({
    id, playerId: player.id, side: x.side, white: white ? player.name : "Chess Tutor", black: white ? "Chess Tutor" : player.name,
    whiteElo: white ? elo : x.level, blackElo: white ? x.level : elo,
  }, live);
  return id;
}

async function reply(live: Live, side: Side) {
  const san = await opponentMove(live.sans, live.level);
  const board = boardOf(live.sans);
  board.move(san);
  await add(live, side, san, board.fen());
}

const g = globalThis as unknown as { __moving?: Set<string> };
const moving = (g.__moving ??= new Set());

/** Loads a game, lets one request at a time change it, and saves the outcome. */
async function turn(id: string, work: (game: Game, live: Live) => Promise<string | null>): Promise<PlayState> {
  if (moving.has(id)) throw new TutorError("The tutor is still thinking about your last move.");
  moving.add(id);
  try {
    const found = await getLive(id);
    if (!found) throw new TutorError("This game is over. Start a new one.");
    const { game, live } = found;
    const result = await work(game, live);
    if (result) await finish(game, live, result); else await saveLive(id, live);
    return await show(game, live, result);
  } finally {
    moving.delete(id);
  }
}

async function finish(game: Game, live: Live, result: string) {
  if (!live.sans.length) return deleteGame(game.id);
  const board = boardOf(live.sans);
  const day = (game.playedAt ?? new Date().toISOString()).slice(0, 10).replaceAll("-", ".");
  for (const [k, v] of [["Event", "Game against the Chess Tutor"], ["Date", day], ["White", game.white], ["Black", game.black], ["Result", result]]) board.setHeader(k, v);
  await finishLive(game.id, { result, pgn: board.pgn(), opening: openingOf(live.sans)?.name ?? null, graph: live.wins.slice(1) });
}

async function show(game: Game, live: Live, result: string | null): Promise<PlayState> {
  // A player who wants the talk afterwards should not see hints of it now.
  const quiet = live.coaching === "end" && !result;
  const n = live.sans.length;
  const theirs = n > 0 && toMove(boardOf(live.sans).fen()) === game.side;
  const items = quiet ? [] : await Promise.all((await listMoments(game.id)).map(async (moment) => ({ moment, chat: (await getChat(moment.id)).entries })));
  return {
    id: game.id, playerId: game.playerId, side: game.side, level: live.level, coaching: live.coaching, sans: live.sans,
    marks: quiet ? live.marks.map(() => null) : live.marks, moments: quiet ? live.moments.map(() => null) : live.moments,
    paused: live.paused, items, chance: !quiet && !result && theirs && live.wins[n] - live.wins[n - 1] >= BIG, result,
  };
}

export async function stateOf(id: string): Promise<PlayState | null> {
  const found = await getLive(id);
  return found && show(found.game, found.live, null);
}

export const playMove = (id: string, ply: number, san: string) => turn(id, async (game, live) => {
  const board = boardOf(live.sans);
  if (live.paused || live.sans.length !== ply || toMove(board.fen()) !== game.side) throw new TutorError("The game has moved on. Reload the page to see where it is.");
  const before = live.wins[ply], best = live.bests[ply], previousMove = live.sans.at(-1) ?? null;
  let move;
  try { move = board.move(san); } catch { throw new TutorError("That move is not legal here."); }
  await add(live, game.side, move.san, move.after, move.san === best ? "best" : "good");
  if (move.san !== best && before - live.wins[ply + 1] >= SUSPICIOUS) {
    const elo = (game.side === "white" ? game.whiteElo : game.blackElo) ?? live.level;
    const facts = await studyMove(move, { ply, side: game.side, previousMove, opening: openingOf(live.sans.slice(0, -1))?.name ?? null, clock: null }, elo, stockfishNow);
    if (facts) {
      const big = facts.winBefore - facts.winAfter >= BIG;
      live.marks[ply] = big ? "mistake" : "slip";
      live.wins[ply + 1] = facts.winAfter;
      live.moments[ply] = await addMoment(game.id, facts);
      live.paused = live.coaching === "all" || (live.coaching === "big" && big);
      if (live.paused) return null;
    }
  }
  return answer(live, game.side);
});

async function answer(live: Live, side: Side): Promise<string | null> {
  const over = resultOf(boardOf(live.sans));
  if (over) return over;
  await reply(live, side);
  return resultOf(boardOf(live.sans));
}

/** Plays on after a stop, with the move as it was. */
export const keepMove = (id: string) => turn(id, async (game, live) => {
  if (!live.paused) throw new TutorError("The game has moved on. Reload the page to see where it is.");
  live.paused = false;
  return answer(live, game.side);
});

/** Goes back to the player's last decision. */
export const takeBack = (id: string) => turn(id, async (game, live) => {
  const mine = live.sans.findLastIndex((_, i) => (i % 2 === 0) === (game.side === "white"));
  if (mine < 0) throw new TutorError("There is no move to take back.");
  for (const list of [live.sans, live.marks, live.moments]) list.length = mine;
  live.wins.length = live.bests.length = mine + 1;
  live.paused = false;
  return null;
});

export const resign = (id: string) => turn(id, async (game) => (game.side === "white" ? "0-1" : "1-0"));

/** The strongest move, for a player who asks for help. */
export async function hintFor(id: string): Promise<{ from: string; to: string }> {
  const found = await getLive(id);
  const best = found?.live.bests.at(-1);
  const board = found && boardOf(found.live.sans);
  if (!best || !board || toMove(board.fen()) !== found.game.side) throw new TutorError("There is no hint for this position.");
  const { from, to } = board.move(best);
  return { from, to };
}
