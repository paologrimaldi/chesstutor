import { readFileSync } from "node:fs";
import path from "node:path";
import { Chess } from "chess.js";

// Names come from github.com/lichess-org/chess-openings (public domain, CC0).
const g = globalThis as unknown as { __openings?: Map<string, string> };

function load(): Map<string, string> {
  const book = new Map<string, string>();
  for (const file of ["a", "b", "c", "d", "e"]) {
    const text = readFileSync(path.join(process.cwd(), "data", "openings", `${file}.tsv`), "utf8");
    for (const row of text.trim().split("\n").slice(1)) {
      const [, name, pgn] = row.split("\t");
      book.set(pgn.replace(/\d+\.\s*/g, "").trim(), name);
    }
  }
  return book;
}

/** The most specific named opening reached by these moves, and how many half-moves were named. */
export function openingOf(sans: string[]): { name: string; plies: number } | null {
  const book = (g.__openings ??= load());
  const clean = sans.slice(0, 40);
  for (let n = clean.length; n > 0; n--) {
    const name = book.get(clean.slice(0, n).join(" "));
    if (name) return { name, plies: n };
  }
  return null;
}

/** Moves that lead on to named openings from here, and how many named lines follow each. */
export function bookMoves(sans: string[]): Map<string, number> {
  const book = (g.__openings ??= load());
  const start = sans.length ? `${sans.join(" ")} ` : "";
  const out = new Map<string, number>();
  for (const line of book.keys()) {
    if (!line.startsWith(start)) continue;
    const next = line.slice(start.length).split(" ")[0];
    if (next) out.set(next, (out.get(next) ?? 0) + 1);
  }
  return out;
}

export function sansOf(pgn: string): string[] {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return chess.history();
}
