import { Chess } from "chess.js";
import { afterAll, describe, expect, it } from "vitest";
import { bookMoves, namedAt, searchOpenings } from "@/lib/book";
import { checkMarks, checkText } from "@/lib/checker";
import { finished, stockfish, stopEngines, winChance } from "@/lib/engine";
import { guideFor, GUIDES } from "@/lib/openingGuides";
import { diagnose } from "@/lib/openingText";
import { play, toMove } from "@/lib/position";
import { buildRepertoire, ownMoves } from "@/lib/repertoire";
import type { Side } from "@/lib/types";

afterAll(stopEngines);
const START = new Chess().fen();

async function chance(path: string[], side: Side) {
  const { fen } = play(START, path)!;
  const end = finished(fen);
  const mover = end ? (end.mate === 0 ? 0 : 50) : winChance((await stockfish(fen, { nodes: 150_000 }))[0]);
  return toMove(fen) === side ? mover : 100 - mover;
}

describe.each(GUIDES)("opening lesson: $name", (g) => {
  const parts = [["white", g.white.frames], ["black", g.black.frames], ["white plan", g.white.plan.frames], ["black plan", g.black.plan.frames], ...(g.trap ? [["trap", g.trap.frames]] : [])] as [string, typeof g.white.frames][];
  it.each(parts)("%s pictures match the board", (_, frames) => {
    for (const f of frames) {
      const at = play(START, f.path);
      expect(at, f.path.join(" ")).not.toBeNull();
      expect({ caption: f.caption, errors: [...checkMarks(f.arrows, f.squares, at!.fen), ...checkText(f.caption, frames.map((x) => play(START, x.path)!.fen))] }).toEqual({ caption: f.caption, errors: [] });
      // An arrow shows a move or a guard, so nothing may stand in its way.
      for (const a of f.arrows) {
        const board = new Chess(at!.fen);
        const piece = board.get(a.from as any)!;
        const reaches = board.attackers(a.to as any, piece.color).includes(a.from as any);
        const pushes = piece.type === "p" && a.from[0] === a.to[0] && !board.get(a.to as any);
        expect(reaches || pushes, `${f.path.join(" ")}: ${a.from}${a.to}`).toBe(true);
      }
    }
  });
  it("Stockfish agrees that the plans are sound", async () => {
    for (const side of ["white", "black"] as const) for (const f of [...g[side].frames, ...g[side].plan.frames]) {
      expect(await chance(f.path, side), `${side}: ${f.path.join(" ")}`).toBeGreaterThan(36);
    }
  });
  if (g.trap) it("Stockfish agrees that the mistake is one", async () => {
    const { who, frames, move } = g.trap!;
    const path = frames.at(-1)!.path;
    const at = path.length > move ? move : path.length - 1;
    expect(await chance(path.slice(0, at), who) - await chance(path.slice(0, at + 1), who)).toBeGreaterThan(3);
    expect(await chance(path, who)).toBeLessThan(40);
  });
});

it("finds the lesson for a full opening name", () => {
  expect(guideFor("Italian Game: Two Knights Defense")?.name).toBe("Italian Game");
  expect(guideFor("Queen's Gambit Accepted: Old Variation")?.name).toBe("Queen's Gambit Accepted");
  expect(guideFor("Grob Opening")).toBeNull();
});

it("knows a position however it was reached", () => {
  const a = play(START, ["d4", "Nf6", "c4", "e6", "Nc3", "d5"])!.fen, b = play(START, ["c4", "e6", "Nc3", "d5", "d4", "Nf6"])!.fen;
  expect(namedAt(a)?.name).toBe(namedAt(b)?.name);
  expect(namedAt(a)?.name).toContain("Queen's Gambit Declined");
  expect(bookMoves(START).map((m) => m.san)).toContain("e4");
  expect(searchOpenings("reti")[0].name).toContain("Réti");
});

const game = (id: string, moves: string, side: Side, result: string, drops: Record<number, number> = {}) => {
  const board = new Chess();
  for (const m of moves.split(" ")) board.move(m);
  let chance = 50;
  const graph = board.history().map((_, i) => (chance -= drops[i] ?? 0));
  return { id, pgn: board.pgn().replace(/\*$/, result), side, result, graph, white: "A", black: "B" };
};

it("finds a mistake that repeats, even when the games reached it by different moves", () => {
  const r = buildRepertoire([
    game("1", "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 h6", "black", "1-0", { 7: 30 }),
    game("2", "e4 e5 Bc4 Nc6 Nf3 Nf6 Ng5 h6", "black", "1-0", { 7: 30 }),
    game("3", "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5", "black", "0-1"),
    game("4", "d4 d5", "white", "1-0"),
  ], []);
  expect(r.groups).toHaveLength(1);
  const [g] = r.groups;
  expect(g).toMatchObject({ name: "Italian Game", side: "black", games: 3, points: 1 });
  expect(g.repeated).toHaveLength(1);
  expect(g.repeated[0]).toMatchObject({ played: "h6", times: 2, faced: 3, drop: 30, ply: 7 });
  expect(r.rare).toEqual([{ name: "Queen's Pawn Game", side: "white", games: 1 }]);
});

it("counts habits only when they repeat, and shows one on a board", () => {
  // White never castles and leaves two pieces at home.
  const slow = "e4 e5 Nf3 Nc6 h3 Nf6 a3 Be7 d3 O-O b3 d6 c3 a6 g3 h6 Qc2 Re8 a4 Bf8";
  const good = "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 Nc3 O-O Bg5 h6 Bh4 a6 a3 Ba7 h3 Be6";
  const games = [0, 1, 2, 3].map((i) => game(`s${i}`, slow, "white", "0-1")).concat([0, 1, 2, 3].map((i) => game(`g${i}`, good, "white", "1-0")));
  const { habits } = buildRepertoire(games, []);
  expect(habits.map((h) => h.key).sort()).toEqual(["sleepers", "uncastled"]);
  const sleepers = habits.find((h) => h.key === "sleepers")!;
  expect(sleepers).toMatchObject({ times: 4, of: 8, score: { with: 0, without: 1 } });
  expect(sleepers.example.squares.map((s) => s.square).sort()).toEqual(["b1", "c1", "f1"]);
  expect(buildRepertoire(games.slice(0, 4), []).habits).toEqual([]);
});

it("counts a player's own moves in a position", () => {
  const games = [game("o1", "e4 e5 Nf3", "white", "1-0"), game("o2", "e4 c5 Nf3", "white", "0-1"), game("o3", "d4 d5 c4", "white", "1/2-1/2")];
  expect(ownMoves(games, START)).toEqual([{ san: "e4", games: 2, points: 1, scored: 2 }, { san: "d4", games: 1, points: 0.5, scored: 1 }]);
});

it("accounts for every game when opponents answer in many ways", () => {
  const replies = ["Nf3", "Nf3", "Nc3", "Nc3", "d4", "d3", "f4", "c3"];
  const [g] = buildRepertoire(replies.map((m, i) => game(`f${i}`, `e4 c5 ${m}`, "black", "0-1")), []).groups;
  expect(g.fork!.replies.map((r) => r.san)).toEqual(["Nf3", "Nc3", "d4", "d3"]);
  expect(g.fork!.rest.map((r) => r.san)).toEqual(["f4", "c3"]);
});

it("names a variation only when it really came up most", () => {
  const list = [game("v1", "d4 c5 dxc5", "black", "0-1"), game("v2", "d4 c5 d5 e5", "black", "0-1")];
  expect(buildRepertoire(list, []).groups[0].variation).toBe("Benoni Defense");
  expect(buildRepertoire([...list, game("v3", "d4 c5 dxc5 e6", "black", "0-1")], []).groups[0].variation).toBe("Benoni Defense: Benoni Gambit Accepted");
});

it("does not call the moves fine when one of them keeps costing something", () => {
  const games = [0, 1, 2, 3].map((i) => game(`d${i}`, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 cxd4 d5", "white", "0-1", { 8: 8 }));
  const [g] = buildRepertoire(games, []).groups, course = { ten: 52, later: 18, games: 9, where: "plan" as const };
  expect(diagnose(course, g)).toContain("The moves are not the problem");
  expect(diagnose(course, g, g.repeated)).toContain("5. cxd4 already costs you something each time");
});
