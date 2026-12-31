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

/** True when a move takes anything, pawns included, that nobody guards. */
const takesFree = ({ move }: Step): boolean =>
  Boolean(move.captured) && !new Chess(move.before).attackers(move.to, move.color === "w" ? "b" : "w").length;

/**
 * Where a line's material result becomes visible. Quiet moves are followed too, because a piece is often
 * lost a few moves later. Points in the middle of a trade, or after a check, do not count.
 */
export function settledAt(steps: Step[]): number {
  const quiet = steps.flatMap((s, i) => {
    const next = steps[i + 1]?.move;
    return i >= 1 && !s.move.san.includes("+") && (next ? !next.captured : !s.move.captured) ? [i] : [];
  });
  if (!quiet.length) return steps.length - 1;
  const balance = (i: number) => material(steps[i].fen, "white");
  const end = balance(quiet.at(-1)!);
  // The first point from which that result holds.
  let at = quiet.length - 1;
  while (at > 0 && balance(quiet[at - 1]) === end) at--;
  return quiet[at];
}

type Color = "w" | "b";
const kingOf = (board: Chess, color: Color) => board.findPiece({ type: "k", color })[0] as Square;

/** How many enemy pieces and pawns reach the squares around a king, and whether the queen is one of them. */
function besiegers(fen: string, color: Color): { count: number; queen: boolean } {
  const board = new Chess(fen);
  const king = kingOf(board, color);
  const enemy = color === "w" ? "b" : "w";
  const found = new Set<Square>();
  for (const df of [-1, 0, 1]) for (const dr of [-1, 0, 1]) {
    const file = king.charCodeAt(0) + df, rank = Number(king[1]) + dr;
    if (file < 97 || file > 104 || rank < 1 || rank > 8) continue;
    for (const s of board.attackers(`${String.fromCharCode(file)}${rank}` as Square, enemy)) found.add(s);
  }
  return { count: found.size, queen: [...found].some((s) => board.get(s)!.type === "q") };
}

function kingTrouble(bad: Step[], good: Step[], me: Color): boolean {
  if (good[0].move.san.startsWith("O-O")) return true;
  // The strongest grip in the first few moves: a check or a pawn move can hide it for a moment.
  const worst = (steps: Step[]) => steps.slice(0, 4).map((x) => besiegers(x.fen, me)).reduce((x, y) => (y.count > x.count ? y : x));
  const after = worst(bad), instead = worst(good);
  // Checks alone can be part of a fight elsewhere, so the attackers must be near the king as well.
  const checks = bad.filter((s) => s.move.color !== me && s.move.san.includes("+")).length;
  return after.queen && after.count >= 3 && (checks >= 2 || after.count > instead.count);
}

const isMinor = (m: Move) => m.piece === "n" || m.piece === "b";
/** True when a move brings a knight or bishop out from its starting row, or castles. */
const develops = (m: Move) => m.san.startsWith("O-O") || (isMinor(m) && m.from[1] === (m.color === "w" ? "1" : "8"));

/** How many squares the moved piece reaches after the move, minus before it. */
function gainsReach({ move, fen }: Step): number {
  const reach = (f: string, from: Square) => {
    const board = new Chess(f);
    let n = 0;
    for (const file of "abcdefgh") for (const rank of "12345678") if (board.attackers(`${file}${rank}` as Square, move.color).includes(from)) n++;
    return n;
  };
  return reach(fen, move.to) - reach(move.before, move.from);
}

/** Bumped when the rules below change, so that stored mistakes are named again. */
export const RULES = 5;

/** "other" means that no rule fits. Such mistakes are never counted as a habit. */
export function themeOf(f: Omit<MomentFacts, "theme">): Theme | "other" {
  const me = f.side === "white" ? "w" : "b";
  const bad = play(f.fenBefore, [f.played, ...f.refutation.moves])!.steps;
  const good = play(f.fenBefore, f.better[0].moves)!.steps;
  const start = material(f.fenBefore, f.side);
  const lost = start - material(bad[settledAt(bad)].fen, f.side);
  const won = material(good[settledAt(good)].fen, f.side) - start;
  // Material that would have gone either way does not explain this mistake.
  const swing = lost + won;
  const reply = bad[1];
  // One pawn counts as the reason only when the chance of winning dropped sharply as well.
  const enough = f.winBefore - f.winAfter >= 15 ? 1 : 2;

  const mateFor = f.better[0].mate;
  if (mateFor !== null && mateFor > 0 && mateFor <= 5) return "missed_mate";
  if (f.refutation.mate !== null && f.refutation.mate < 0 && f.refutation.mate >= -6) return "allowed_mate";

  const best = good[0].move, played = bad[0].move;
  const missed = (): Theme | null => {
    // The player who took the piece, only with the wrong one, did not miss it.
    const sameCapture = played.captured && played.to === best.to;
    if (won >= 2 && swing >= 2) return takesLoose(good[0]) && !sameCapture ? "free_piece" : isFork(good[0]) ? "missed_fork" : "missed_tactic";
    return enough === 1 && won >= 1 && takesFree(good[0]) && !sameCapture ? "free_piece" : null;
  };
  const allowed = (): Theme | null => {
    if (!reply || lost < enough || swing < enough) return null;
    // A single pawn that falls much later is a slow loss, not a tactic.
    if (lost < 2 && !reply.move.captured && !bad[3]?.move.captured) return null;
    if (played.captured && reply.move.to === played.to) return "losing_capture";
    if (takesLoose(reply) || takesFree(reply)) return "hanging_piece";
    if (isFork(reply) || (bad[3] && isFork(bad[3]))) return "allowed_fork";
    return "overlooked_tactic";
  };
  // Whichever was worth more explains the mistake.
  const byMaterial = won > lost ? missed() ?? allowed() : allowed() ?? missed();
  if (byMaterial) return byMaterial;
  if (f.phase === "endgame") return "endgame";
  if (kingTrouble(bad, good, me)) return "king_safety";
  if (f.phase === "opening" && develops(best) && !develops(played)) return "development";
  const calm = f.phase === "middlegame" && !played.captured && !played.san.includes("+");
  const quietPiece = calm && best.piece !== "p" && best.piece !== "k" && !best.captured && !best.san.includes("+");
  if (quietPiece && gainsReach(good[0]) >= 3 && gainsReach(bad[0]) < 3) return "passive_plan";
  return positional(f, bad, good) ?? "other";
}

/** True when a capture is answered on the same square and neither side comes out ahead by more than a pawn. */
function isTrade(steps: Step[]): boolean {
  const [a, b] = steps;
  if (!a.move.captured) return false;
  return a.move.captured === "p" ? a.move.piece === "p" : b?.move.to === a.move.to && Boolean(b.move.captured) && Math.abs(VALUE[a.move.captured] - VALUE[a.move.piece]) <= 1;
}

/** Mistakes that cost no material at once. Each name states something that can be seen in the moves themselves. */
function positional(f: Pick<MomentFacts, "side">, bad: Step[], good: Step[]): Theme | null {
  const played = bad[0].move, best = good[0].move, reply = bad[1]?.move;
  if (isTrade(bad) && played.captured !== "p" && !(isTrade(good) && best.to === played.to)) return "helpful_trade";
  if (reply?.piece === "p" && played.piece !== "p" && !played.captured) {
    // The pawn hits the very piece that has just moved, so that move was wasted.
    if (new Chess(bad[1].fen).attackers(played.to, reply.color).includes(reply.to)) return "chased_piece";
  }
  if (isTrade(good) && !(played.captured && played.to === best.to)) return "skipped_trade";
  const enemy = f.side === "white" ? "b" : "w";
  if (best.piece === "p" && !best.captured && played.piece !== "p") {
    const board = new Chess(good[0].fen);
    const hits = board.board().flat().some((p) => p && p.color === enemy && p.type !== "k" && board.attackers(p.square, best.color).includes(best.to));
    if (hits) return "missed_break";
  }
  if (played.piece === "p" && !played.captured && best.piece !== "p") return "early_push";
  if (played.piece === best.piece && played.from === best.from && !played.captured && !best.captured && played.piece !== "p" && played.piece !== "k") return "wrong_square";
  return null;
}
