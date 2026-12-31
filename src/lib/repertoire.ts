import { Chess } from "chess.js";
import { namedAt } from "./book";
import { pointsFor } from "./patterns";
import { positionKey } from "./position";
import type { Game, Highlight, Moment, Side } from "./types";

// Finds what repeats in the openings of any player, from the moves and the scan's scores. No AI is used here.

/** How many half-moves count as the opening: twelve moves for each side. */
const PLIES = 24;
const MOVE_TEN = 20;
/** Average drop in winning chance, in points, that makes a repeated move worth showing. */
const REPEATED_DROP = 5;
const SINGLE_DROP = 12;

type Step = { san: string; before: string; key: string; after: string; piece: string; from: string };
type OpeningGame = Pick<Game, "id" | "pgn" | "side" | "result" | "graph" | "white" | "black">;
type Read = { game: OpeningGame; steps: Step[]; points: number | null; name: string };

export type Slip = {
  /** Moves of one of the games that led here; other games may have used another order. */
  path: string[]; fen: string; ply: number; side: Side; played: string;
  /** Games where this move was played here, and games where the player had to move here. */
  times: number; faced: number;
  /** Average drop in winning chance, 0 to 100. */
  drop: number;
  gameIds: string[]; momentId: string | null;
};
export type Reply = { san: string; games: number; points: number; scored: number };
export type OpeningGroup = {
  slug: string; name: string; side: Side; games: number; points: number; scored: number;
  /** The full name reached most often, such as "Italian Game: Giuoco Piano". */
  variation: string;
  /** The moves these games share. */
  line: string[]; fen: string;
  /** Average winning chance after ten moves, in games that were scanned and got that far. */
  afterTen: { chance: number; games: number } | null;
  repeated: Slip[]; single: Slip[];
  /** The first position where opponents went different ways, and how each went. */
  fork: { path: string[]; replies: Reply[] } | null;
  gameIds: string[];
};
export type Habit = {
  key: "uncastled" | "sleepers" | "queen" | "wander"; title: string; tip: string;
  times: number; of: number;
  /** Share of points won with and without it, 0 to 1. Null when there are too few games to compare. */
  score: { with: number; without: number } | null;
  example: { gameId: string; fen: string; side: Side; squares: Highlight[]; opponent: string };
};
export type Repertoire = { games: number; groups: OpeningGroup[]; rare: { name: string; side: Side; games: number }[]; habits: Habit[] };

const g = globalThis as unknown as { __openingSteps?: Map<string, Step[] | null> };

/** The opening moves of a game, or null when it did not start from the normal position. */
function stepsOf(game: Pick<Game, "id" | "pgn">): Step[] | null {
  const cache = (g.__openingSteps ??= new Map());
  let steps = cache.get(game.id);
  if (steps === undefined) {
    const chess = new Chess();
    chess.loadPgn(game.pgn);
    const moves = chess.history({ verbose: true }).slice(0, PLIES);
    steps = moves[0]?.before === new Chess().fen()
      ? moves.map((m) => ({ san: m.san, before: m.before, key: positionKey(m.before), after: m.after, piece: m.piece, from: m.from }))
      : null;
    if (cache.size > 5000) cache.clear();
    cache.set(game.id, steps);
  }
  return steps;
}

/** The last named position of a game. Looking at positions, not move order, finds openings reached another way. */
function nameOf(steps: Step[]): string {
  for (let i = steps.length - 1; i >= 0; i--) {
    const named = namedAt(steps[i].after);
    if (named) return named.name;
  }
  return "Unusual opening";
}
export const familyOf = (name: string) => name.split(":")[0].split(",")[0];
export const slugOf = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const mine = (ply: number, side: Side) => (ply % 2 === 0) === (side === "white");
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
function mostCommon<T>(list: T[]): T {
  const n = new Map<T, number>();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0][0];
}

/** Moves the games share, for as long as enough of them agree. */
function sharedLine(reads: Read[]): Step[] {
  const line: Step[] = [];
  let left = reads;
  while (line.length < 16) {
    const next = left.filter((r) => r.steps[line.length]);
    if (!next.length) break;
    const san = mostCommon(next.map((r) => r.steps[line.length].san));
    const same = next.filter((r) => r.steps[line.length].san === san);
    if (same.length < Math.max(2, reads.length * 0.4)) break;
    line.push(same[0].steps[line.length]);
    left = same;
  }
  return line;
}

function findSlips(reads: Read[], moments: Map<string, Moment>): Slip[] {
  const faced = new Map<string, { read: Read; ply: number }[]>();
  for (const read of reads) read.steps.forEach((s, ply) => {
    if (mine(ply, read.game.side)) faced.set(s.key, [...(faced.get(s.key) ?? []), { read, ply }]);
  });
  const slips: Slip[] = [];
  for (const visits of faced.values()) {
    const byMove = new Map<string, typeof visits>();
    for (const v of visits) {
      const { san } = v.read.steps[v.ply];
      byMove.set(san, [...(byMove.get(san) ?? []), v]);
    }
    for (const [played, list] of byMove) {
      const drops = list.flatMap(({ read, ply }) => {
        const graph = read.game.graph;
        return graph?.[ply] === undefined ? [] : [(ply ? graph[ply - 1] : 50) - graph[ply]];
      });
      const drop = drops.length ? sum(drops) / drops.length : 0;
      if (drop < (list.length >= 2 ? REPEATED_DROP : SINGLE_DROP)) continue;
      const { read, ply } = list[0];
      slips.push({
        path: read.steps.slice(0, ply).map((s) => s.san), fen: read.steps[ply].before, ply, side: read.game.side, played,
        times: list.length, faced: visits.length, drop, gameIds: list.map((v) => v.read.game.id),
        momentId: list.map((v) => `${v.read.game.id}-${v.ply}`).find((id) => moments.has(id)) ?? null,
      });
    }
  }
  return slips.sort((a, b) => b.drop * b.times - a.drop * a.times);
}

function findFork(reads: Read[]): OpeningGroup["fork"] {
  const side = reads[0].game.side;
  let left = reads;
  const path: string[] = [];
  for (let ply = 0; ply < 14; ply++) {
    left = left.filter((r) => r.steps[ply]);
    if (left.length < 3) return null;
    const counts = new Map<string, Read[]>();
    for (const r of left) counts.set(r.steps[ply].san, [...(counts.get(r.steps[ply].san) ?? []), r]);
    const sorted = [...counts].sort((a, b) => b[1].length - a[1].length);
    if (!mine(ply, side) && sorted.filter(([, l]) => l.length >= 2).length >= 2 && path.length >= 2) {
      return {
        path,
        replies: sorted.slice(0, 4).map(([san, l]) => {
          const scored = l.flatMap((r) => (r.points === null ? [] : [r.points]));
          return { san, games: l.length, points: sum(scored), scored: scored.length };
        }),
      };
    }
    path.push(sorted[0][0]);
    left = sorted[0][1];
  }
  return null;
}

const HABITS: Record<Habit["key"], { title: string; tip: string }> = {
  uncastled: { title: "Your king is still in the middle after ten moves", tip: "Castle before you start anything else." },
  sleepers: { title: "Two or more knights and bishops have not moved after ten moves", tip: "Bring every knight and bishop out before you attack." },
  queen: { title: "Your queen moves twice or more in the first eight moves", tip: "Let the queen wait. Each time she is chased, your opponent gets a free move." },
  wander: { title: "One knight or bishop makes three or more of your first eight moves", tip: "Move each piece once before you move one again." },
};

function findHabits(reads: Read[]): Habit[] {
  const long = reads.filter((r) => r.steps.length >= MOVE_TEN);
  if (long.length < 5) return [];
  const hits: Record<Habit["key"], { read: Read; squares: string[] }[]> = { uncastled: [], sleepers: [], queen: [], wander: [] };
  for (const read of long) {
    const { side } = read.game;
    const own = read.steps.filter((_, ply) => mine(ply, side));
    const firstTen = own.slice(0, 10), firstEight = own.slice(0, 8);
    const color = side === "white" ? "w" : "b";
    const board = new Chess(read.steps[MOVE_TEN - 1].after);
    const king = board.findPiece({ type: "k", color })[0]!;
    // Without queens a king in the middle is often fine.
    if (!firstTen.some((s) => s.san.startsWith("O-O")) && board.findPiece({ type: "q", color: color === "w" ? "b" : "w" }).length) hits.uncastled.push({ read, squares: [king] });
    const home = side === "white" ? ["b1", "g1", "c1", "f1"] : ["b8", "g8", "c8", "f8"];
    const asleep = home.filter((sq, i) => { const p = board.get(sq as any); return p?.color === color && p.type === (i < 2 ? "n" : "b") && !own.slice(0, 10).some((s) => s.from === sq); });
    if (asleep.length >= 2) hits.sleepers.push({ read, squares: asleep });
    if (firstEight.filter((s) => s.piece === "q").length >= 2) hits.queen.push({ read, squares: board.findPiece({ type: "q", color }) });
    // Follow each knight and bishop from square to square.
    const trips = new Map<string, number>();
    for (const s of firstEight) if (s.piece === "n" || s.piece === "b") {
      const to = /([a-h][1-8])[+#]?$/.exec(s.san)![1];
      const n = (trips.get(s.from) ?? 0) + 1;
      trips.delete(s.from);
      trips.set(to, n);
    }
    const busy = [...trips].find(([, n]) => n >= 3);
    if (busy) hits.wander.push({ read, squares: board.get(busy[0] as any)?.color === color ? [busy[0]] : [] });
  }
  const share = (list: Read[]) => { const p = list.flatMap((r) => (r.points === null ? [] : [r.points])); return p.length >= 4 ? sum(p) / p.length : null; };
  return (Object.keys(HABITS) as Habit["key"][]).flatMap((key) => {
    const list = hits[key];
    if (list.length < 3 || list.length / long.length < 0.2) return [];
    const with_ = share(list.map((h) => h.read)), without = share(long.filter((r) => !list.some((h) => h.read === r)));
    // The clearest example is a lost game in which the mark can be shown.
    const pick = list.find((h) => h.read.points === 0 && h.squares.length) ?? list[0];
    return [{
      key, ...HABITS[key], times: list.length, of: long.length,
      score: with_ !== null && without !== null ? { with: with_, without } : null,
      example: {
        gameId: pick.read.game.id, fen: pick.read.steps[MOVE_TEN - 1].after, side: pick.read.game.side,
        squares: pick.squares.map((square) => ({ square, kind: "danger" as const })),
        opponent: pick.read.game.side === "white" ? pick.read.game.black : pick.read.game.white,
      },
    }];
  }).sort((a, b) => cost(b) - cost(a));
}
/** Habits that go with worse results come first, then the most frequent. */
const cost = (h: Habit) => (h.score ? (h.score.without - h.score.with) * h.times : 0) + h.times / 100;

export function buildRepertoire(games: OpeningGame[], moments: Moment[]): Repertoire {
  const reads: Read[] = games.flatMap((game) => {
    const steps = stepsOf(game);
    return steps ? [{ game, steps, points: pointsFor(game), name: nameOf(steps) }] : [];
  });
  const byId = new Map(moments.map((m) => [m.id, m]));
  const families = new Map<string, Read[]>();
  for (const r of reads) {
    const key = `${r.game.side}-${slugOf(familyOf(r.name))}`;
    families.set(key, [...(families.get(key) ?? []), r]);
  }
  const groups: OpeningGroup[] = [];
  const rare: Repertoire["rare"] = [];
  for (const [slug, list] of families) {
    const { side } = list[0].game;
    const name = familyOf(list[0].name);
    if (list.length < 2) { rare.push({ name, side, games: list.length }); continue; }
    const scored = list.flatMap((r) => (r.points === null ? [] : [r.points]));
    const ten = list.flatMap((r) => (r.game.graph?.[MOVE_TEN - 1] === undefined ? [] : [r.game.graph[MOVE_TEN - 1]]));
    const slips = findSlips(list, byId);
    const line = sharedLine(list);
    groups.push({
      slug, name, side, games: list.length, points: sum(scored), scored: scored.length, variation: mostCommon(list.map((r) => r.name)),
      line: line.map((s) => s.san), fen: line.at(-1)?.after ?? new Chess().fen(),
      afterTen: ten.length ? { chance: sum(ten) / ten.length, games: ten.length } : null,
      repeated: slips.filter((s) => s.times >= 2), single: slips.filter((s) => s.times < 2),
      fork: findFork(list), gameIds: list.map((r) => r.game.id),
    });
  }
  groups.sort((a, b) => b.games - a.games);
  return { games: reads.length, groups, rare, habits: findHabits(reads) };
}

/** What this player did in one position, for the opening database. */
export function ownMoves(games: OpeningGame[], fen: string): Reply[] {
  const key = positionKey(fen);
  const out = new Map<string, Reply>();
  for (const game of games) {
    const step = stepsOf(game)?.find((s) => s.key === key);
    if (!step) continue;
    const r = out.get(step.san) ?? { san: step.san, games: 0, points: 0, scored: 0 };
    const points = pointsFor(game);
    r.games++;
    if (points !== null) { r.points += points; r.scored++; }
    out.set(step.san, r);
  }
  return [...out.values()].sort((a, b) => b.games - a.games);
}
