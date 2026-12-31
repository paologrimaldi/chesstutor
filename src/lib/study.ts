import { Chess } from "chess.js";
import { finished, stockfish, winChance, type Line } from "./engine";
import { describeReading, shifts } from "./positional";
import { structureOf } from "./structures";
import { play, sideName, toMove } from "./position";
import { saveStudy } from "./store";
import type { EngineLine, Moment, MomentFacts, Study } from "./types";

// The scan looks at every move briefly. When the player asks about one moment, the engine looks at that
// moment again for longer, and also answers the question a coach asks first: what is the opponent up to?

const NODES = 900_000;
const PLIES = 16;

const flip = (l: Line): Line => ({ ...l, cp: l.cp === null ? null : -l.cp, mate: l.mate === null ? null : -l.mate });

/** The same position with the other side to move, or null when that is not a legal position. */
export function passed(fen: string): string | null {
  if (new Chess(fen).isCheck()) return null;
  const [board, turn, castling] = fen.split(" ");
  const other = `${board} ${turn === "w" ? "b" : "w"} ${castling} - 0 1`;
  try { return finished(other) ? null : (new Chess(other), other); } catch { return null; }
}

export async function study(facts: MomentFacts): Promise<Study> {
  /** What follows one first move, from the player's point of view. Falls back to the scan's line. */
  const follow = async (first: string, known: EngineLine): Promise<EngineLine> => {
    const { fen } = play(facts.fenBefore, [first])!;
    if (finished(fen)) return known;
    const [reply] = await stockfish(fen, { nodes: NODES });
    if (!reply?.moves.length || reply.cp === null && reply.mate === null) return known;
    const mine = flip(reply);
    return { moves: [first, ...reply.moves].slice(0, PLIES), cp: mine.cp, mate: mine.mate, win: winChance(mine) };
  };
  const idle = passed(facts.fenBefore);
  const [played, best, threat] = await Promise.all([
    follow(facts.played, { ...facts.refutation, moves: [facts.played, ...facts.refutation.moves] }),
    follow(facts.better[0].moves[0], facts.better[0]),
    idle ? stockfish(idle, { nodes: NODES / 2 }).then(([l]) => l) : null,
  ]);
  return {
    played, best,
    threat: idle && threat?.moves.length ? { fen: idle, moves: threat.moves.slice(0, 6), drop: Math.max(0, facts.winBefore - (100 - winChance(threat))) } : null,
  };
}

/** The study saved with a moment, or a new one. */
export async function studied(moment: Moment): Promise<Study> {
  if (moment.study) return moment.study;
  const s = await study(moment.facts);
  await saveStudy(moment.id, s);
  return s;
}

/** Facts with the deeper lines in place of the short ones, so that everything downstream uses them. */
export function deepen(facts: MomentFacts, s: Study): MomentFacts {
  return { ...facts, refutation: { ...s.played, moves: s.played.moves.slice(1) }, better: [s.best, ...facts.better.slice(1)] };
}

/** Where a line comes to rest: the last position, among the first twelve moves or so, that is not in the middle of a trade or a check. */
export function restingPlace(fen: string, moves: string[]): { at: number; fen: string } {
  const { steps } = play(fen, moves)!;
  for (let i = Math.min(steps.length, 12) - 1; i > 0; i--) {
    const next = steps[i + 1]?.move;
    if (!steps[i].move.san.includes("+") && (next ? !next.captured : !steps[i].move.captured)) return { at: i + 1, fen: steps[i].fen };
  }
  return { at: steps.length, fen: steps.at(-1)?.fen ?? fen };
}

const NAMES: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

/** Which piece goes where over a line: "knight f3-d2-c4". This is what a plan looks like on the board. */
export function routes(fen: string, moves: string[], side: "white" | "black"): string[] {
  const color = side === "white" ? "w" : "b";
  const trips: { piece: string; stops: string[]; taken: boolean }[] = [];
  for (const { move } of play(fen, moves)?.steps ?? []) {
    if (move.color !== color) {
      const lost = trips.find((t) => !t.taken && t.stops.at(-1) === move.to);
      if (lost && move.captured) lost.taken = true;
      continue;
    }
    const trip = trips.find((t) => !t.taken && t.stops.at(-1) === move.from);
    if (trip) trip.stops.push(move.to);
    else trips.push({ piece: NAMES[move.piece], stops: [move.from, move.to], taken: false });
  }
  return trips.map((t) => `${t.piece} ${t.stops.join("-")}${t.taken ? " (then traded or taken)" : ""}`);
}

/** The moves really played from this moment on, starting with the played one. Empty while a game is still going on. */
export function reality(facts: MomentFacts, pgn: string): string[] {
  try {
    const board = new Chess();
    board.loadPgn(pgn);
    const moves = board.history().slice(facts.ply, facts.ply + 9);
    return moves[0] === facts.played ? moves : [];
  } catch { return []; }
}

/** How much a move cost, in words. Uses the longer look, because the scan's quick one can be well off. */
export function sizeOf(s: Pick<Study, "best" | "played">): string {
  const lost = s.best.win - s.played.win;
  const pawns = s.best.cp !== null && s.played.cp !== null ? (s.best.cp - s.played.cp) / 100 : null;
  const about = pawns !== null && pawns >= 0.75 && pawns < 9 ? `, worth about ${pawns < 1.25 ? "a pawn" : `${Math.round(pawns)} pawns`}` : "";
  if (lost >= 30) return `it turned the game${about}`;
  if (lost >= 13 || (pawns ?? 0) >= 1.5) return `a serious mistake${about}, but not the end of the game`;
  return `a small slip${about}`;
}

/** The positional evidence in words, for the tutor. `facts` must already be deepened. */
export function describeStudy(facts: MomentFacts, s: Study, happened: string[] = []): string {
  const them = facts.side === "white" ? "black" : "white";
  const best = restingPlace(facts.fenBefore, s.best.moves), worse = restingPlace(facts.fenBefore, s.played.moves);
  const change = shifts(worse.fen, best.fen, facts.side);
  const plan = (moves: string[], side: "white" | "black") => routes(facts.fenBefore, moves, side).join("; ") || "nothing yet";
  const named = structureOf(facts.fenBefore);
  const later = structureOf(best.fen);
  const book = named ?? later;
  const out = [
    book ? `KNOWN STRUCTURE ${named ? "on the board" : "that the best line leads to"}: ${book.name}. ${book.what}\n${(["white", "black"] as const).map((c) => `  ${sideName(c)} in general: ${book.plans[c].aim} ${book.plans[c].pieces} ${book.plans[c].avoid}`).join("\n")}\nThis is general knowledge. Use what the lines of this position support, and leave out the rest.\n` : "",
    `SIZE OF THE MISTAKE: ${sizeOf(s)}.`,
    happened.length > 1 ? `WHAT HAPPENED NEXT in the real game: ${happened.join(" ")}.` : "",
    `\nFEATURES of the position before the move, read from the board:\n${describeReading(facts.fenBefore)}`,
    `\nFEATURES after the played line (step ${worse.at} of REFUTATION):\n${describeReading(worse.fen)}`,
    `\nFEATURES after the best line (step ${best.at} of BETTER 1):\n${describeReading(best.fen)}`,
    change.length ? `\nWhat changes hands between those two positions: ${change.map((c) => c.text).join("; ")}.` : "",
    `\nWhere the pieces travel. In the best line, the player: ${plan(s.best.moves, facts.side)}. The opponent: ${plan(s.best.moves, them)}. After the played move, the opponent: ${plan(s.played.moves, them)}.`,
  ];
  if (s.threat) {
    const does = play(s.threat.fen, s.threat.moves)!.steps.map((x) => x.move.san).join(" ");
    out.push(`\nOPPONENT'S IDEA: if the player could pass, ${sideName(toMove(s.threat.fen))} would play ${does}. ${s.threat.drop >= 12 ? "That is a real threat, so the player's move had to deal with it." : s.threat.drop >= 5 ? "That would improve the opponent's position." : "That is not dangerous yet, so the player had time for a plan of their own."}`);
  }
  return out.filter(Boolean).join("\n");
}
