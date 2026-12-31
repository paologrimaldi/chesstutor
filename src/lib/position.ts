import { Chess, type Move } from "chess.js";
import type { Path, Side } from "./types";

export const NAMES: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const sideName = (s: Side) => (s === "white" ? "White" : "Black");
export const toMove = (fen: string): Side => (fen.split(" ")[1] === "w" ? "white" : "black");

/** Plays a path from a position. Returns null if any move is illegal. */
export function play(fen: string, path: Path): { fen: string; steps: { move: Move; fen: string }[] } | null {
  const board = new Chess(fen);
  const steps: { move: Move; fen: string }[] = [];
  for (const san of path) {
    try {
      const move = board.move(san);
      steps.push({ move, fen: board.fen() });
    } catch {
      return null;
    }
  }
  return { fen: board.fen(), steps };
}

export function uciToSan(fen: string, uci: string[]): string[] {
  const board = new Chess(fen);
  const out: string[] = [];
  for (const u of uci) {
    try {
      out.push(board.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    } catch {
      break;
    }
  }
  return out;
}

/** Material in pawns, from one side's point of view. */
export function material(fen: string, side: Side): number {
  let total = 0;
  for (const c of fen.split(" ")[0]) {
    const v = VALUES[c.toLowerCase()];
    if (v) total += c === c.toUpperCase() ? v : -v;
  }
  return side === "white" ? total : -total;
}

export function describePieces(fen: string): string {
  const board = new Chess(fen).board().flat().filter((p) => p !== null);
  const list = (color: "w" | "b") =>
    "kqrbnp".split("").flatMap((t) => {
      const squares = board.filter((p) => p.color === color && p.type === t).map((p) => p.square);
      return squares.length ? [`${NAMES[t]}${squares.length > 1 ? "s" : ""} ${squares.join(" ")}`] : [];
    }).join(", ");
  return `White: ${list("w")}. Black: ${list("b")}.`;
}

export function describeMove(m: Move): string {
  const who = m.color === "w" ? "White" : "Black";
  if (m.san.startsWith("O-O")) return `${who} castles`;
  let s = `${who} ${NAMES[m.piece]} ${m.from} to ${m.to}`;
  if (m.captured) s += `, takes ${NAMES[m.captured]}`;
  if (m.promotion) s += `, becomes a ${NAMES[m.promotion]}`;
  if (m.san.endsWith("#")) s += ", checkmate";
  else if (m.san.endsWith("+")) s += ", check";
  return s;
}

export function moveLabel(ply: number, san: string): string {
  return `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "..."} ${san}`;
}

/** The same for every move order that reaches a position: the board, whose turn it is, castling and en passant. */
export const positionKey = (fen: string): string => fen.split(" ").slice(0, 4).join(" ");
