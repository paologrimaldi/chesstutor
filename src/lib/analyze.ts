import { Chess, type Move } from "chess.js";
import { finished, humanMoves, stockfish, winChance, type Line, type Score } from "./engine";
import { phaseOf, themeOf } from "./themes";
import { openingOf } from "./openings";
import type { EngineLine, Game, MomentFacts } from "./types";

const SCAN_NODES = 60_000;
const DEEP_NODES = 400_000;
/** A move matters when it costs at least this many points of winning chance. */
export const MIN_LOSS = 8;
export const MAX_MOMENTS = 6;
const LINE_PLIES = 12;

export type Progress = (done: number, total: number) => void;

const flip = (s: Score): Score => ({ cp: s.cp === null ? null : -s.cp, mate: s.mate === null ? null : -s.mate });

export async function analyzeGame(game: Pick<Game, "pgn" | "side">, elo: number, progress: Progress = () => {}) {
  const chess = new Chess();
  chess.loadPgn(game.pgn);
  const moves = chess.history({ verbose: true });
  const fens = [moves[0].before, ...moves.map((m) => m.after)];
  const total = fens.length + MAX_MOMENTS;
  let done = 0;

  const chances = await Promise.all(fens.map(async (fen) => {
    const end = finished(fen);
    // Side to move has been mated: its chance is 0.
    const score = end ?? (await stockfish(fen, { nodes: SCAN_NODES }))[0] ?? { cp: 0, mate: null };
    progress(++done, total);
    const mover = end?.mate === 0 ? 0 : winChance(score);
    return fen.split(" ")[1] === (game.side === "white" ? "w" : "b") ? mover : 100 - mover;
  }));

  const clocks = clockReader(chess);
  const sans = moves.map((m) => m.san);
  const opening = moves[0].before === new Chess().fen() ? openingOf(sans) : null;
  const candidates = moves
    .map((m, ply) => ({ ply, loss: chances[ply] - chances[ply + 1], mine: m.color === (game.side === "white" ? "w" : "b") }))
    .filter((c) => c.mine && c.loss >= MIN_LOSS)
    .sort((a, b) => b.loss - a.loss)
    .slice(0, MAX_MOMENTS + 2);

  const studied = await Promise.all(candidates.map(async ({ ply }) => {
    const fact = await studyMove(moves[ply], { ply, side: game.side, previousMove: ply > 0 ? sans[ply - 1] : null, opening: opening?.name ?? null, clock: clocks(ply) }, elo);
    progress(Math.min(++done, total), total);
    return fact;
  }));
  const facts = studied.filter((f) => f !== null);
  const top = facts.sort((a, b) => b.winBefore - b.winAfter - (a.winBefore - a.winAfter)).slice(0, MAX_MOMENTS).sort((a, b) => a.ply - b.ply);
  return { graph: chances.slice(1).map((c) => Math.round(c * 10) / 10), moments: top };
}

/** Takes a long look at one move of the player. Returns null when it turns out not to be costly. */
export async function studyMove(move: Move, about: Pick<MomentFacts, "ply" | "side" | "previousMove" | "opening" | "clock">, elo: number, engine = stockfish): Promise<MomentFacts | null> {
  const end = finished(move.after);
  const [before, after, people] = await Promise.all([
    engine(move.before, { nodes: DEEP_NODES, multipv: 3 }),
    end ? Promise.resolve<Line[]>([]) : engine(move.after, { nodes: DEEP_NODES }),
    humanMoves(move.before, elo),
  ]);
  const reply: EngineLine = end
    ? { moves: [], ...flip(end), win: 50 }
    : line({ ...after[0], ...flip(after[0]) });
  const better = before.map(line).filter((l) => l.moves[0] !== move.san && l.win - reply.win >= MIN_LOSS / 2);
  // The deeper look sometimes shows that the played move was fine after all.
  if (!better.length || better[0].win - reply.win < MIN_LOSS) return null;
  const fact = {
    ...about, fenBefore: move.before, played: move.san, winBefore: better[0].win, winAfter: reply.win, better, refutation: reply,
    humanMoves: people, phase: phaseOf(move.before, about.ply),
  };
  return { ...fact, theme: themeOf(fact) };
}

/** Reads "[%clk 0:03:12]" comments. Chess.com and Lichess both write the time left after each move. */
function clockReader(chess: Chess): (ply: number) => MomentFacts["clock"] {
  const byFen = new Map(chess.getComments().map((c) => [c.fen, c.comment]));
  const start = Number(/^(\d+)(?:\+\d+)?$/.exec(chess.getHeaders().TimeControl ?? "")?.[1]);
  const fens = chess.history({ verbose: true }).map((m) => m.after);
  return (ply) => {
    const t = /\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(byFen.get(fens[ply]) ?? "");
    return t && start ? { left: Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3]), start } : null;
  };
}

function line(l: Line): EngineLine {
  return { moves: l.moves.slice(0, LINE_PLIES), cp: l.cp, mate: l.mate, win: Math.round(winChance(l) * 10) / 10 };
}

/** Maia works on the Lichess scale. Chess.com blitz ratings run roughly 300 points lower at club level. */
export function lichessScale(lichess: number | null, chesscom: number | null): number {
  if (lichess) return lichess;
  if (chesscom) return Math.min(2600, chesscom + 300);
  return 1500;
}
