import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { Chess } from "chess.js";
import { positionKey } from "./position";

// The opening database. It has two layers:
// - names and book moves from github.com/lichess-org/chess-openings (public domain, CC0), always present;
// - how often each move is played and how it scores, counted from the public Lichess game files (CC0) by
//   scripts/build-opening-stats.mjs. The app works without this second file.

export type Named = { name: string; eco: string; moves: string[] };
type Spot = { named: Named | null; moves: Map<string, string> };
/** Won by White, drawn, won by Black. */
export type Tally = [number, number, number];
type Stats = { source: string; games: number; positions: Record<string, Record<string, Tally[]>> };

export const BANDS = ["Under 1400", "1400 to 1799", "1800 to 2199", "2200 and up"] as const;
export const bandOf = (lichessElo: number) => (lichessElo < 1400 ? 0 : lichessElo < 1800 ? 1 : lichessElo < 2200 ? 2 : 3);

const g = globalThis as unknown as { __book?: { spots: Map<string, Spot>; all: Named[] }; __stats?: Stats | null };

function load() {
  const spots = new Map<string, Spot>();
  const all: Named[] = [];
  const start = new Chess().fen();
  // Lines share their first moves, so each distinct beginning is played only once.
  const seen = new Map<string, string>([["", start]]);
  const spot = (fen: string) => {
    const key = positionKey(fen);
    let s = spots.get(key);
    if (!s) spots.set(key, (s = { named: null, moves: new Map() }));
    return s;
  };
  for (const file of ["a", "b", "c", "d", "e"]) {
    const text = readFileSync(path.join(process.cwd(), "data", "openings", `${file}.tsv`), "utf8");
    for (const row of text.trim().split("\n").slice(1)) {
      const [eco, name, pgn] = row.split("\t");
      const moves = pgn.replace(/\d+\.\s*/g, "").trim().split(/\s+/);
      let fen = start, line = "";
      for (const san of moves) {
        const next = line ? `${line} ${san}` : san;
        let after = seen.get(next);
        if (!after) {
          const board = new Chess(fen);
          board.move(san);
          seen.set(next, (after = board.fen()));
        }
        spot(fen).moves.set(san, positionKey(after));
        fen = after;
        line = next;
      }
      const named = { name, eco, moves };
      spot(fen).named = named;
      all.push(named);
    }
  }
  return { spots, all };
}
const book = () => (g.__book ??= load());

export const namedAt = (fen: string): Named | null => book().spots.get(positionKey(fen))?.named ?? null;
/** Moves from here that opening theory has a name for, and the name of the position they lead to. */
export function bookMoves(fen: string): { san: string; name: string | null }[] {
  const { spots } = book();
  return [...(spots.get(positionKey(fen))?.moves ?? [])].map(([san, key]) => ({ san, name: spots.get(key)?.named?.name ?? null }));
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['\u2019]/g, "");
export function searchOpenings(query: string, max = 12): Named[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return book().all
    .filter((n) => { const name = plain(`${n.eco} ${n.name}`); return words.every((w) => name.includes(w)); })
    .sort((a, b) => a.name.length - b.name.length || a.moves.length - b.moves.length)
    .filter((n, i, list) => list.findIndex((x) => x.name === n.name) === i)
    .slice(0, max);
}

function stats(): Stats | null {
  if (g.__stats === undefined) {
    const file = path.join(process.cwd(), "data", "openings", "stats.json.gz");
    g.__stats = existsSync(file) ? (JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as Stats) : null;
  }
  return g.__stats;
}
export const statsSource = () => { const s = stats(); return s && { source: s.source, games: s.games }; };

/** What players in one rating band did in this position. Empty when nobody got here or there are no counts. */
export function playedAt(fen: string, band: number): Map<string, Tally> {
  const moves = stats()?.positions[positionKey(fen)];
  return new Map(Object.entries(moves ?? {}).flatMap(([san, t]) => (t[band]?.some(Boolean) ? [[san, t[band]] as [string, Tally]] : [])));
}
