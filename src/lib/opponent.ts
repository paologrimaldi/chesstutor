import { Chess } from "chess.js";
import { humanMove, stockfishNow, winChance } from "./engine";
import { bookMoves } from "./openings";

// Picks moves that a person at a chosen level might play. Maia does this when it is installed. Without it,
// we ask Stockfish for its best moves and let chance choose among them: the lower the level, the more
// often a worse move is picked. The levels are estimates on the Lichess scale.

const CHOICES = 14;
const NODES = 40_000;

/** How forgiving the choice is: a move this many points of winning chance worse is picked about a third as often. */
export const looseness = (level: number) => 16 * Math.exp(-(level - 800) / 650);

export type Choice = { san: string; loss: number };

/** Draws one move. "eye" is lower for things people rarely miss, such as taking back. */
export function draw(choices: Choice[], level: number, last: { to: string; captured: boolean } | null, random = Math.random): string {
  const takesBack = last?.captured && choices[0].san.includes(`x${last.to}`);
  const mates = choices[0].san.endsWith("#");
  const eye = looseness(level) * (mates ? 0.25 : takesBack ? 0.4 : 1);
  const weights = choices.map((c) => Math.exp(-c.loss / eye));
  let r = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < choices.length; i++) if ((r -= weights[i]) <= 0) return choices[i].san;
  return choices[0].san;
}

export async function opponentMove(sans: string[], level: number, random = Math.random): Promise<string> {
  const board = new Chess();
  for (const s of sans) board.move(s);
  const fen = board.fen();
  const person = await humanMove(fen, level);
  if (person) return person;
  const lines = await stockfishNow(fen, { nodes: NODES, multipv: CHOICES });
  const best = Math.max(...lines.map(winChance));
  const choices = lines.map((l) => ({ san: l.moves[0], loss: best - winChance(l) })).sort((a, b) => a.loss - b.loss);
  // Known openings first, so that games start the way real ones do.
  const known = sans.length < 10 ? bookMoves(sans) : new Map<string, number>();
  const book = choices.filter((c) => c.loss < 7 && known.has(c.san));
  if (book.length) {
    let r = random() * book.reduce((n, c) => n + known.get(c.san)!, 0);
    for (const c of book) if ((r -= known.get(c.san)!) <= 0) return c.san;
  }
  const last = board.history({ verbose: true }).at(-1);
  return draw(choices, level, last ? { to: last.to, captured: Boolean(last.captured) } : null, random);
}
