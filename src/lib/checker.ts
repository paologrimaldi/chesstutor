import { Chess } from "chess.js";
import { material, play } from "./position";
import { read, type Reading } from "./positional";
import type { Arrow, Extras, Highlight, MomentFacts, Path, Side } from "./types";

// Nothing the tutor writes reaches the player until it has passed through here.
// We check what a chess board can settle: legal moves, where pieces stand, and claims of mate.
// Judgements such as "this square is weak" are not checked.

const SAN = /(?<![A-Za-z0-9])(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN])[+#]?(?![A-Za-z0-9])/g;
const PIECES: Record<string, string> = { king: "k", queen: "q", rook: "r", bishop: "b", knight: "n", pawn: "p" };
// Only claims that mate happens. "Try to find a mate here" is a fair thing to say when there is none.
const MATE = /\b(?:is|are|gets?|be|been|being|was)\s+(?:check)?mated\b|\b(?:is|it's|forces?|forced|leads? to|ends? (?:in|with)|delivers?|gives?|with|threatens?|allows?)\s+(?:a\s+)?(?:forced\s+)?(?:check)?mate\b|\bmates?\s+in\s+(?:one|two|three|four|five|\d)\b|(?:^|[.!?]\s+)checkmate\b/i;
const NAME = "(king|queen|rook|bishop|knight|pawn)";
const ON = new RegExp(`(?:\\b(white|black)(?:['\u2019]s)?\\s+)?\\b${NAME}\\s+(?:(?:is |sits |stands |lands |standing |sitting )?on|(?:is|sits|stands|standing|sitting) at)\\s+([a-h][1-8])\\b`, "gi");
const AT = new RegExp(`\\b([a-h][1-8])[- ]${NAME}\\b`, "gi");

// Claims about pawns and files that the board settles as well.
const PAWN = /\b(isolated|doubled|backward|passed)\s+(?:[a-h]-?)?pawns?\s+(?:is |are |stands? )?on\s+([a-h][1-8])\b/gi;
const FILE = /\b(half-open|semi-open|open)\s+([a-h])(?:-|\s)file\b/gi;

const VALUE = { queen: 9, rook: 5, bishop: 3, knight: 3, piece: 3, exchange: 2, pawn: 1 } as const;
const AHEAD = /\b(?:a|an|one|the)\s+(?:whole |full |clear |extra )?(queen|rook|bishop|knight|piece|exchange|pawn)\s+(?:up|ahead|down)\b/gi;
const HAPPENED = /\bin (?:the|your|this) (?:actual |real )?game\b|\bgame line\b|\byou (?:traded|took|captured|recaptured|castled|retreated|won|lost)\b|\b(?:white|black|your opponent)(?:'s \w+)? (?:took|captured|recaptured|traded|castled|won)\b/i;

/** Finds analysis told as if it had been played. */
export function checkHistory(text: string): string[] {
  const m = HAPPENED.exec(text);
  return m ? [`"${m[0]}" tells analysis as if it had happened. The game went another way. Say what can or would follow instead.`] : [];
}

/** Every position the player could be shown for this moment. */
export function knownPositions(facts: MomentFacts, extra: Path[] = []): string[] {
  const paths: Path[] = [[facts.played, ...facts.refutation.moves], ...facts.better.map((b) => b.moves), ...extra];
  const fens = new Set([facts.fenBefore]);
  for (const p of paths) for (const s of play(facts.fenBefore, p)?.steps ?? []) fens.add(s.fen);
  return [...fens];
}

export function checkText(text: string, fens: string[], opts: { maxMoves?: number; side?: Side } = {}): string[] {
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
  let readings: Reading[] | null = null;
  const anywhere = (test: (r: Reading) => boolean) => (readings ??= fens.map(read)).some(test);
  for (const [whole, kind, square] of text.matchAll(PAWN)) {
    const key = kind.toLowerCase() as "isolated" | "doubled" | "backward" | "passed";
    const at = square.toLowerCase();
    if (!anywhere((r) => [...r.w[key], ...r.b[key]].includes(at as any))) errors.push(`"${whole}" is wrong: no pawn on ${at} is ${key} in the lines you were given.`);
  }
  for (const [whole, , letter] of text.matchAll(FILE)) {
    const f = letter.toLowerCase();
    if (!anywhere((r) => r.open.includes(f) || r.halfOpen.w.includes(f) || r.halfOpen.b.includes(f))) errors.push(`"${whole}" is wrong: both sides still have a pawn on that file in every line you were given.`);
  }
  for (const { 0: whole, 1: piece, index } of text.matchAll(AHEAD)) {
    const worth = VALUE[piece.toLowerCase() as keyof typeof VALUE];
    // "You are a bishop up" also has to have the right side ahead.
    const you = opts.side && /\byou(?:'re|’re| are| end(?: up)?| stay| come out| would be)[^.,;]{0,12}$/i.test(text.slice(0, index));
    const sign = /down$/i.test(whole) ? -1 : 1;
    if (!fens.some((f) => Math.abs((you ? sign * material(f, opts.side!) : Math.abs(material(f, "white"))) - worth) < 1)) errors.push(`"${whole}" is wrong: no position in your lines has that difference in material.`);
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

/** True when a piece of this kind could make the hop on an empty board. */
function canHop(type: string, color: string, from: string, to: string): boolean {
  const df = Math.abs(from.charCodeAt(0) - to.charCodeAt(0)), up = (Number(to[1]) - Number(from[1])) * (color === "w" ? 1 : -1), dr = Math.abs(up);
  if (!df && !dr) return false;
  if (type === "n") return df * dr === 2;
  if (type === "b") return df === dr;
  if (type === "r") return !df || !dr;
  if (type === "q") return df === dr || !df || !dr;
  if (type === "k") return df <= 1 && dr <= 1;
  return df ? df === 1 && up === 1 : up === 1 || (up === 2 && from[1] === (color === "w" ? "2" : "7"));
}

export function checkScene(scene: Required<Extras>, fen: string): string[] {
  const board = new Chess(fen);
  const errors: string[] = [];
  const real = (s: string) => /^[a-h][1-8]$/.test(s);
  if (scene.routes.length > 2) errors.push("Use at most two routes on one picture.");
  if (scene.focus.length > 12) errors.push("Focus on at most twelve squares.");
  if (scene.labels.length > 2) errors.push("Use at most two labels on one picture.");
  for (const s of [...scene.focus, ...scene.labels.map((l) => l.square)]) if (!real(s)) errors.push(`"${s}" is not a square.`);
  for (const l of scene.labels) if (l.text.trim().split(/\s+/).length > 4) errors.push(`The label "${l.text}" is too long. Use at most three words.`);
  for (const { stops } of scene.routes) {
    const name = stops.join("-");
    if (stops.length < 2 || !stops.every(real)) { errors.push(`Route ${name} must list at least two squares.`); continue; }
    const piece = board.get(stops[0] as any);
    if (!piece) { errors.push(`Route ${name} starts on an empty square in the position being shown.`); continue; }
    for (let i = 1; i < stops.length; i++) if (!canHop(piece.type, piece.color, stops[i - 1], stops[i])) errors.push(`Route ${name}: that piece cannot go from ${stops[i - 1]} to ${stops[i]} in one move.`);
    const end = board.get(stops.at(-1) as any);
    if (end?.color === piece.color && end.type === "p") errors.push(`Route ${name} ends on a square held by its own pawn.`);
  }
  return errors;
}
