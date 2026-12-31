import { Chess, type Move, type Square } from "chess.js";
import { material, play } from "./position";
import type { MomentFacts, Phase, Theme } from "./types";

// Names the kind of mistake from the engine's lines alone, so the same mistake always gets the same
// name and scanning a player's games costs no AI usage.

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
type Step = { move: Move; fen: string };

export function phaseOf(fen: string, ply: number): Phase {
  let pieces = 0;
  for (const c of fen.split(" ")[0].toLowerCase()) if ("nbrq".includes(c)) pieces += VALUE[c];
  return pieces <= 26 ? "endgame" : ply < 20 ? "opening" : "middlegame";
}

/** True when the piece that just moved attacks two or more things it can win. */
export function isFork(step: Step): boolean {
  const board = new Chess(step.fen);
  const { to, color } = step.move;
  const mine = board.get(to)!;
  const enemy = color === "w" ? "b" : "w";
  // A forking piece that can simply be taken is not a fork.
  if (board.attackers(to, enemy).length && !board.attackers(to, color).length) return false;
  const targets = board.board().flat().filter((p) => p && p.color === enemy && p.type !== "p"
    && board.attackers(p.square, color).includes(to)
    && (VALUE[p.type] > VALUE[mine.type] || !board.attackers(p.square, enemy).length));
  return targets.length >= 2;
}

/** True when a move takes a piece that nobody guards, or that is worth more than the piece taking it. */
export function takesLoose({ move }: Step): boolean {
  if (!move.captured || VALUE[move.captured] < 3) return false;
  const guards = new Chess(move.before).attackers(move.to, move.color === "w" ? "b" : "w");
  return !guards.length || VALUE[move.captured] > VALUE[move.piece];
}

/** Index of the last step before the line goes quiet: the first point with no capture or check to follow. */
export function settledAt(steps: Step[]): number {
  for (let i = 1; i < steps.length; i++) {
    const next = steps[i + 1]?.move;
    if (!next || (!next.captured && !next.san.includes("+") && !steps[i].move.san.includes("+"))) return i;
  }
  return steps.length - 1;
}

function kingInCentre(fen: string, color: "w" | "b"): boolean {
  const square = new Chess(fen).findPiece({ type: "k", color })[0] as Square;
  return "def".includes(square[0]);
}

export function themeOf(f: Omit<MomentFacts, "theme">): Theme {
  const me = f.side === "white" ? "w" : "b";
  const bad = play(f.fenBefore, [f.played, ...f.refutation.moves])!.steps;
  const good = play(f.fenBefore, f.better[0].moves)!.steps;
  const start = material(f.fenBefore, f.side);
  const lost = start - material(bad[settledAt(bad)].fen, f.side);
  const won = material(good[settledAt(good)].fen, f.side) - start;
  const reply = bad[1];

  const mateFor = f.better[0].mate;
  if (mateFor !== null && mateFor > 0 && mateFor <= 5) return "missed_mate";
  if (f.refutation.mate !== null && f.refutation.mate < 0 && f.refutation.mate >= -6) return "allowed_mate";

  if (reply && lost >= 2) {
    if (bad[0].move.captured && reply.move.to === bad[0].move.to) return "losing_capture";
    if (takesLoose(reply)) return "hanging_piece";
    if (isFork(reply) || (bad[3] && isFork(bad[3]))) return "allowed_fork";
    return "overlooked_tactic";
  }
  if (won >= 2) {
    if (takesLoose(good[0])) return "free_piece";
    if (isFork(good[0])) return "missed_fork";
    return "missed_tactic";
  }
  if (f.phase === "endgame") return "endgame";
  const checks = bad.filter((s) => s.move.color !== me && s.move.san.includes("+")).length;
  if (checks >= 2 || (f.ply >= 16 && kingInCentre(bad[0].fen, me))) return "king_safety";
  return f.phase === "opening" ? "development" : "passive_plan";
}
