import { Chess } from "chess.js";
import { bookMoves, namedAt, playedAt, type Tally } from "./book";
import { play } from "./position";
import type { Reply } from "./repertoire";

export type ExplorerMove = { san: string; name: string | null; book: boolean; tally: Tally | null; games: number; own: Reply | null };
export type ExplorerPosition = {
  fen: string; name: string | null; eco: string | null; moves: ExplorerMove[]; total: number;
};
export const MAX_PATH = 40;

/** Reads "e4,e5,Nf3". Returns null when a move is not legal. */
export function readPath(text: string): { path: string[]; fen: string } | null {
  const path = text.split(",").map((s) => s.trim()).filter(Boolean);
  if (path.length > MAX_PATH) return null;
  const at = play(new Chess().fen(), path);
  return at && { path: at.steps.map((s) => s.move.san), fen: at.fen };
}

export function explore(path: string[], fen: string, band: number, own: Reply[]): ExplorerPosition {
  const played = playedAt(fen, band), book = bookMoves(fen);
  // The name of the last named position on the way here still describes it.
  let named = null;
  for (let n = path.length; n > 0 && !named; n--) named = namedAt(play(new Chess().fen(), path.slice(0, n))!.fen);
  const sans = new Set([...played.keys(), ...own.map((o) => o.san), ...book.map((b) => b.san)]);
  const moves = [...sans].map((san): ExplorerMove => {
    const tally = played.get(san) ?? null, b = book.find((x) => x.san === san);
    const after = play(fen, [san]);
    return { san, name: b?.name ?? (after && namedAt(after.fen)?.name) ?? null, book: Boolean(b), tally, games: tally ? tally[0] + tally[1] + tally[2] : 0, own: own.find((o) => o.san === san) ?? null };
  }).sort((a, b) => b.games - a.games || (b.own?.games ?? 0) - (a.own?.games ?? 0) || Number(b.book) - Number(a.book) || bookWeight(fen, b.san) - bookWeight(fen, a.san));
  return { fen, name: named?.name ?? null, eco: named?.eco ?? null, moves: moves.slice(0, 14), total: moves.reduce((n, m) => n + m.games, 0) };
}
/** Without counts, a move that leads to more named lines comes first. */
const bookWeight = (fen: string, san: string) => { const after = play(fen, [san]); return after ? bookMoves(after.fen).length : 0; };
