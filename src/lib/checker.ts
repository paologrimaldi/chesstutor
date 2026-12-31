import { Chess } from "chess.js";
import { play } from "./position";
import type { Arrow, Highlight, MomentFacts, Path } from "./types";

// Nothing the tutor writes reaches the player until it has passed through here.
// We check what a chess board can settle: legal moves, where pieces stand, and claims of mate.
// Judgements such as "this square is weak" are not checked.

const SAN = /(?<![A-Za-z0-9])(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN])[+#]?(?![A-Za-z0-9])/g;
const PIECES: Record<string, string> = { king: "k", queen: "q", rook: "r", bishop: "b", knight: "n", pawn: "p" };
// Only claims that mate happens. "Try to find a mate here" is a fair thing to say when there is none.
const MATE = /\b(?:is|are|gets?|be|been|being|was)\s+(?:check)?mated\b|\b(?:is|it's|forces?|forced|leads? to|ends? (?:in|with)|delivers?|gives?|with|threatens?|allows?)\s+(?:a\s+)?(?:forced\s+)?(?:check)?mate\b|\bmates?\s+in\s+(?:one|two|three|four|five|\d)\b|(?:^|[.!?]\s+)checkmate\b/i;
const NAME = "(king|queen|rook|bishop|knight|pawn)";
const ON = new RegExp(`(?:\\b(white|black)(?:['\u2019]s)?\\s+)?\\b${NAME}\\s+(?:is |sits |stands |lands |standing |sitting )?(?:on|at)\\s+([a-h][1-8])\\b`, "gi");
const AT = new RegExp(`\\b([a-h][1-8])[- ]${NAME}\\b`, "gi");

/** Every position the player could be shown for this moment. */
export function knownPositions(facts: MomentFacts, extra: Path[] = []): string[] {
  const paths: Path[] = [[facts.played, ...facts.refutation.moves], ...facts.better.map((b) => b.moves), ...extra];
  const fens = new Set([facts.fenBefore]);
  for (const p of paths) for (const s of play(facts.fenBefore, p)?.steps ?? []) fens.add(s.fen);
  return [...fens];
}

export function checkText(text: string, fens: string[], opts: { maxMoves?: number } = {}): string[] {
  const errors: string[] = [];
  const boards = fens.map((f) => new Chess(f));
  const legal = new Set(boards.flatMap((b) => b.moves()));
  const legalBare = new Set([...legal].map((m) => m.replace(/[+#]/g, "")));
  const has = (type: string, square: string, color?: string) =>
    boards.some((b) => { const p = b.get(square as any); return p?.type === type && (!color || p.color === color); });

  const moves = text.match(SAN) ?? [];
  for (const m of new Set(moves)) {
    const bare = m.replace(/[+#]/g, "");
    const placed = /^[KQRBN][a-h][1-8]$/.test(m) && has(m[0].toLowerCase(), m.slice(1));
    if (m.endsWith("#") ? !legal.has(m) : !legalBare.has(bare) && !placed) {
      errors.push(`"${m}" is not a legal move in any position from the lines you were given.`);
    }
  }
  if (opts.maxMoves !== undefined && moves.length > opts.maxMoves) {
    errors.push(`Too much notation: ${moves.length} moves written out, at most ${opts.maxMoves} allowed here. Describe what happens in words instead.`);
  }
  for (const [whole, color, piece, square] of text.matchAll(ON)) {
    if (!has(PIECES[piece.toLowerCase()], square.toLowerCase(), color?.[0].toLowerCase())) errors.push(`"${whole.trim()}" is wrong: that piece never stands on ${square} in the lines you were given.`);
  }
  for (const [whole, square, piece] of text.matchAll(AT)) {
    if (!has(PIECES[piece.toLowerCase()], square.toLowerCase())) errors.push(`"${whole}" is wrong: there is no ${piece} on ${square} in the lines you were given.`);
  }
  if (MATE.test(text) && !boards.some((b) => b.isCheckmate())) {
    errors.push("You mention mate, but no line you were given ends in checkmate.");
  }
  return errors;
}

export function checkMarks(arrows: Arrow[], squares: Highlight[], fen: string): string[] {
  const board = new Chess(fen);
  const errors: string[] = [];
  if (arrows.length > 4) errors.push("Use at most four arrows on one picture.");
  if (squares.length > 6) errors.push("Colour at most six squares on one picture.");
  for (const s of squares) if (!/^[a-h][1-8]$/.test(s.square)) errors.push(`"${s.square}" is not a square.`);
  for (const a of arrows) {
    if (!/^[a-h][1-8]$/.test(a.from) || !/^[a-h][1-8]$/.test(a.to) || a.from === a.to) errors.push(`Arrow ${a.from} to ${a.to} is not between two squares.`);
    else if (!board.get(a.from as any)) errors.push(`Arrow ${a.from} to ${a.to} starts on an empty square in the position being shown.`);
  }
  return errors;
}
