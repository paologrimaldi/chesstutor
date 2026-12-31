import { Chess } from "chess.js";
import { namedAt } from "./book";
import { familyOf, slugOf } from "./names";
import { pointsFor } from "./patterns";
import { positionKey } from "./position";
import { guideBySlug, guideFor } from "./openingGuides";
import { structureOf, type StructureKey } from "./structures";
import type { Game, Highlight, Moment, Side } from "./types";

// Finds what repeats in the openings of any player, from the moves and the scan's scores. No AI is used here.

/** How many half-moves count as the opening: twelve moves for each side. */
const OPENING = 24;
const MOVE_TEN = 20;
/** Plans are followed until move twenty-five. */
const MOVE_25 = 50;
/** Average drop in winning chance, in points, that makes a repeated move worth showing. */
const REPEATED_DROP = 5;
const SINGLE_DROP = 12;

type Step = { san: string; before: string; key: string; after: string; piece: string; from: string };
type OpeningGame = Pick<Game, "id" | "pgn" | "side" | "result" | "graph" | "white" | "black"> & Partial<Pick<Game, "source">>;
/** Games against the tutor stay out: moves can be taken back there, so they say little about what the player knows. */
const real = (games: OpeningGame[]) => games.filter((g) => g.source !== "tutor");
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
export type Reply = Share & { san: string };
export type OpeningGroup = {
  slug: string; name: string; side: Side; games: number; points: number; scored: number;
  /** The full name reached most often, such as "Italian Game: Giuoco Piano". The plain name when no variation stands out. */
  variation: string;
  /** Lessons that fit these games, the best fit first. */
  lessons: string[];
  /** The moves these games share. */
  line: string[]; fen: string;
  course: Course | null;
  /** The pawn push that carries the plan, and how games went with and without it. */
  push: { square: string; made: Share; missed: Share } | null;
  repeated: Slip[]; single: Slip[];
  /** The first position where opponents went different ways, and how each went. */
  fork: { path: string[]; replies: Reply[]; rest: Reply[] } | null;
  gameIds: string[];
};
export type Share = { games: number; points: number; scored: number };
/** Average winning chance after move ten and after move twenty-five, in the games that lasted that long. */
export type Course = {
  ten: number; later: number; games: number;
  /** Where these games are lost: before move ten, in the plan after it, or later on. "fine" when none stands out. */
  where: "opening" | "plan" | "later" | "fine";
};
/** How a player does in one pawn structure, whichever opening it came from. */
export type StructureRecord = Share & {
  key: StructureKey; owner: Side; side: Side; course: Course | null;
  push: OpeningGroup["push"]; openings: string[];
  example: { gameId: string; fen: string; opponent: string };
};
export type Habit = {
  key: "uncastled" | "sleepers" | "queen" | "wander"; title: string; tip: string;
  times: number; of: number;
  /** Share of points won with and without it, 0 to 1. */
  score: { with: number; without: number };
  example: { gameId: string; fen: string; side: Side; squares: Highlight[]; opponent: string };
};
export type Repertoire = { games: number; groups: OpeningGroup[]; rare: { name: string; side: Side; games: number }[]; habits: Habit[]; structures: StructureRecord[] };

const g = globalThis as unknown as { __openingSteps?: Map<string, Step[] | null> };

/** The opening moves of a game, or null when it did not start from the normal position. */
export function openingSteps(game: Pick<Game, "id" | "pgn">): Step[] | null {
  const cache = (g.__openingSteps ??= new Map());
  let steps = cache.get(game.id);
  if (steps === undefined) {
    const chess = new Chess();
    chess.loadPgn(game.pgn);
    const moves = chess.history({ verbose: true }).slice(0, MOVE_25);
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

const mine = (ply: number, side: Side) => (ply % 2 === 0) === (side === "white");
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
function mostCommon<T>(list: T[]): T {
  const n = new Map<T, number>();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0][0];
}

/** The most common one, if it came up at least twice and nothing else came up as often. */
function leading(names: string[]): string | null {
  const times = (x: string) => names.filter((n) => n === x).length, top = mostCommon(names);
  return times(top) >= 2 && !names.some((n) => n !== top && times(n) === times(top)) ? top : null;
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
  for (const read of reads) read.steps.slice(0, OPENING).forEach((s, ply) => {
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
      const replies = sorted.map(([san, l]) => ({ san, ...shareOf(l) }));
      return { path, replies: replies.slice(0, 4), rest: replies.slice(4) };
    }
    path.push(sorted[0][0]);
    left = sorted[0][1];
  }
  return null;
}

const shareOf = (reads: Read[]): Share => {
  const scored = reads.flatMap((r) => (r.points === null ? [] : [r.points]));
  return { games: reads.length, points: sum(scored), scored: scored.length };
};

function courseOf(reads: Read[]): Course | null {
  const known = reads.filter((r) => r.game.graph?.[MOVE_25 - 1] !== undefined);
  // Short games count for the opening only, because most of them were decided there.
  const early = reads.filter((r) => r.game.graph?.[MOVE_TEN - 1] !== undefined);
  if (early.length < 4) return null;
  const mean = (list: Read[], ply: number) => sum(list.map((r) => r.game.graph![Math.min(ply, r.game.graph!.length) - 1])) / list.length;
  const ten = mean(early, MOVE_TEN), later = mean(early, MOVE_25);
  const { points, scored } = shareOf(early);
  const where = ten < 44 ? "opening" : ten - later >= 7 ? "plan" : scored >= 3 && known.length && later - (points / scored) * 100 >= 9 ? "later" : "fine";
  return { ten, later, games: early.length, where };
}

/** The first push that the player sometimes made and sometimes did not, with enough games on both sides to compare. */
function pushOf(reads: Read[], breaks: string[]): OpeningGroup["push"] {
  const long = reads.filter((r) => r.steps.length >= 30);
  for (const square of breaks) {
    // Pawn moves that land there, by a push or by a capture, once the first moves are over.
    const made = long.filter((r) => r.steps.some((s, ply) => ply >= 8 && s.piece === "p" && mine(ply, r.game.side) && s.san.replace(/[+#]/g, "") === square));
    const missed = long.filter((r) => !made.includes(r));
    const did = shareOf(made), not = shareOf(missed);
    // Shown only when the plan clearly paid off: a small difference between a few games says nothing.
    if (did.scored >= 3 && not.scored >= 3 && did.points / did.scored - not.points / not.scored >= 0.2) return { square, made: did, missed: not };
  }
  return null;
}

/** The structure a game settled into around move twelve. */
function settled(read: Read): { found: NonNullable<ReturnType<typeof structureOf>>; fen: string } | null {
  for (const ply of [24, 28, 20]) {
    const fen = read.steps[ply - 1]?.after;
    const found = fen && structureOf(fen);
    if (found) return { found, fen };
  }
  return null;
}

function findStructures(reads: Read[]): StructureRecord[] {
  const groups = new Map<string, { read: Read; at: NonNullable<ReturnType<typeof settled>> }[]>();
  for (const read of reads) {
    const at = settled(read);
    if (!at) continue;
    const key = `${at.found.key} ${at.found.owner} ${read.game.side}`;
    groups.set(key, [...(groups.get(key) ?? []), { read, at }]);
  }
  return [...groups.values()].filter((l) => l.length >= 3).map((list) => {
    const all = list.map((x) => x.read), { found } = list[0].at, { side } = all[0].game;
    // A lost game shows best what the plan was for.
    const pick = list.find((x) => x.read.points === 0) ?? list[0];
    const { game } = pick.read;
    return {
      key: found.key, owner: found.owner, side, ...shareOf(all), course: courseOf(all), push: pushOf(all, found.plans[side].breaks),
      openings: [...new Set(all.map((r) => familyOf(r.name)))].slice(0, 3),
      example: { gameId: game.id, fen: pick.at.fen, opponent: side === "white" ? game.black : game.white },
    };
  }).sort((a, b) => b.games - a.games);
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
  const share = (list: Read[]) => { const s = shareOf(list); return s.scored >= 3 ? s.points / s.scored : null; };
  return (Object.keys(HABITS) as Habit["key"][]).flatMap((key) => {
    const list = hits[key];
    if (list.length < 3 || list.length / long.length < 0.2) return [];
    // Beginner's advice is noise unless this player's own results show that it matters.
    const with_ = share(list.map((h) => h.read)), without = share(long.filter((r) => !list.some((h) => h.read === r)));
    if (with_ === null || without === null || without - with_ < 0.15) return [];
    // The clearest example is a lost game in which the mark can be shown.
    const pick = list.find((h) => h.read.points === 0 && h.squares.length) ?? list[0];
    return [{
      key, ...HABITS[key], times: list.length, of: long.length,
      score: { with: with_, without },
      example: {
        gameId: pick.read.game.id, fen: pick.read.steps[MOVE_TEN - 1].after, side: pick.read.game.side,
        squares: pick.squares.map((square) => ({ square, kind: "danger" as const })),
        opponent: pick.read.game.side === "white" ? pick.read.game.black : pick.read.game.white,
      },
    }];
  }).sort((a, b) => (b.score.without - b.score.with) * b.times - (a.score.without - a.score.with) * a.times);
}

export function buildRepertoire(games: OpeningGame[], moments: Moment[]): Repertoire {
  const reads: Read[] = real(games).flatMap((game) => {
    const steps = openingSteps(game);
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
    const fits = new Map<string, number>();
    for (const read of list) { const l = guideFor(read.name); if (l) fits.set(l.slug, (fits.get(l.slug) ?? 0) + 1); }
    // A lesson for a variation teaches more about these games than one for the whole opening.
    const special = ([slug, n]: [string, number]) => Number(n >= 2 && guideBySlug(slug)!.covers.some((c) => c.includes(":")));
    const lessons = [...fits].sort((a, b) => special(b) - special(a) || b[1] - a[1]).map(([l]) => l);
    const slips = findSlips(list, byId);
    const line = sharedLine(list);
    const variation = leading(list.map((r) => r.name)) ?? name;
    groups.push({
      slug, name, side, ...shareOf(list), variation, lessons,
      line: line.map((s) => s.san), fen: line.at(-1)?.after ?? new Chess().fen(),
      course: courseOf(list), push: pushOf(list, (lessons[0] && guideBySlug(lessons[0])?.[side].plan.breaks) || []),
      repeated: slips.filter((s) => s.times >= 2), single: slips.filter((s) => s.times < 2),
      fork: findFork(list), gameIds: list.map((r) => r.game.id),
    });
  }
  groups.sort((a, b) => b.games - a.games);
  return { games: reads.length, groups, rare, habits: findHabits(reads), structures: findStructures(reads) };
}

/** What this player did in one position, for the opening database. */
export function ownMoves(games: OpeningGame[], fen: string): Reply[] {
  const key = positionKey(fen);
  const out = new Map<string, Reply>();
  for (const game of real(games)) {
    const step = openingSteps(game)?.find((s) => s.key === key);
    if (!step) continue;
    const r = out.get(step.san) ?? { san: step.san, games: 0, points: 0, scored: 0 };
    const points = pointsFor(game);
    r.games++;
    if (points !== null) { r.points += points; r.scored++; }
    out.set(step.san, r);
  }
  return [...out.values()].sort((a, b) => b.games - a.games);
}
