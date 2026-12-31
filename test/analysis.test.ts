import { afterAll, describe, expect, it, vi } from "vitest";
import { analyzeGame } from "@/lib/analyze";
import { checkMarks, checkText, knownPositions } from "@/lib/checker";
import { parseSearch, stopEngines } from "@/lib/engine";
import { fromLichess, fromPgn, splitPgn } from "@/lib/importers";
import { openingOf } from "@/lib/openings";
import { buildReport } from "@/lib/patterns";
import { play } from "@/lib/position";
import { autoFrames } from "@/lib/storyboard";
import { isFork, themeOf } from "@/lib/themes";
import type { MomentFacts, Moment } from "@/lib/types";

afterAll(stopEngines);

// Three short games by an invented player.
const SHILLING = `[Event "Test"]\n[White "Ann"]\n[Black "Bob"]\n[Result "0-1"]\n[TimeControl "180+2"]\n\n1. e4 { [%clk 0:03:00] } 1... e5 { [%clk 0:03:00] } 2. Nf3 { [%clk 0:02:58] } 2... Nc6 { [%clk 0:02:58] } 3. Bc4 { [%clk 0:02:50] } 3... Nd4 { [%clk 0:02:55] } 4. Nxe5 { [%clk 0:02:40] } 4... Qg5 { [%clk 0:02:50] } 5. Nxf7 { [%clk 0:00:12] } 5... Qxg2 { [%clk 0:02:45] } 6. Rf1 { [%clk 0:00:10] } 6... Qxe4+ { [%clk 0:02:40] } 7. Be2 { [%clk 0:00:08] } 7... Nf3# { [%clk 0:02:38] } 0-1`;
const SCHOLAR = `[Event "Test"]\n[White "Bob"]\n[Black "Ann"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

describe("PGN files", () => {
  it("splits files with several games and finds the player's side", () => {
    const { games, unreadable } = fromPgn(`${SHILLING}\r\n\r\n${SCHOLAR}\n\n[Event "Broken"]\n\n1. e4 e9 *`, "ann");
    expect(games.map((g) => g.side)).toEqual(["white", "black"]);
    expect(unreadable).toBe(1);
    expect(games[1].opening).toBeTruthy();
  });
  it("does not split on bracketed comments inside a game", () => {
    expect(splitPgn(`[Event "x"]\n\n1. e4 {\n[%clk 0:01:00] }\ne5 *`)).toHaveLength(1);
  });
  it("names an opening", () => expect(openingOf(["e4", "e5", "Nf3", "Nc6", "Bb5"])?.name).toBe("Ruy Lopez"));
});

it("asks Lichess only for the chosen speeds and keeps the number asked for", async () => {
  const game = (i: number) => JSON.stringify({ id: `g${i}`, variant: "standard", speed: "blitz", createdAt: 0, players: { white: { user: { name: "Ann" } }, black: { user: { name: "Bob" } } }, pgn: SCHOLAR });
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response([1, 2, 3, 4].map(game).join("\n")));
  try {
    expect(await fromLichess("ann", ["blitz", "daily"], 2)).toHaveLength(2);
    expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get("perfType")).toBe("blitz,correspondence");
  } finally { fetch.mockRestore(); }
});

it("ignores engine scores that are only bounds", () => {
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const lines = parseSearch(start, ["info depth 9 multipv 1 score cp 30 pv e2e4 e7e5", "info depth 10 multipv 1 score cp 90 lowerbound pv d2d4", "bestmove d2d4"]);
  expect(lines).toEqual([{ cp: 30, mate: null, moves: ["e4", "e5"], chance: null }]);
});

describe("a whole game", () => {
  it("finds the decisive mistakes, names them and builds pictures", async () => {
    const { graph, moments } = await analyzeGame({ pgn: SHILLING, side: "white" }, 1500);
    expect(graph).toHaveLength(14);
    expect(graph.at(-1)).toBe(0);
    const blunder = moments.find((m) => m.played === "Nxf7")!;
    expect(blunder).toBeDefined();
    expect(blunder.clock).toEqual({ left: 12, start: 180 });
    for (const m of moments) {
      expect(m.better[0].moves[0]).not.toBe(m.played);
      for (const f of autoFrames(m)) {
        const p = play(m.fenBefore, f.path);
        expect(p).not.toBeNull();
        expect(checkMarks(f.arrows, f.squares, p!.fen)).toEqual([]);
      }
    }
  });
  it("sees that a mate was allowed", async () => {
    const { moments } = await analyzeGame({ pgn: SCHOLAR, side: "black" }, 1500);
    expect(moments.at(-1)).toMatchObject({ played: "Nf6", theme: "allowed_mate" });
  });
});

const line = (moves: string[], win = 50, mate: number | null = null) => ({ moves, win, mate, cp: mate === null ? 0 : null });
const facts = (x: Partial<MomentFacts> & Pick<MomentFacts, "fenBefore" | "played" | "side">): Omit<MomentFacts, "theme"> => ({
  ply: 30, previousMove: null, winBefore: 60, winAfter: 20, better: [], refutation: line([]), opening: null, humanMoves: null, phase: "middlegame", clock: null, ...x,
});

describe("naming mistakes", () => {
  it.each([
    ["hanging_piece", facts({ side: "black", fenBefore: "3r2k1/5ppp/8/3n4/8/7P/5PP1/3R2K1 b - - 0 1", played: "Re8", better: [line(["Kf8"])], refutation: line(["Rxd5"]) })],
    ["allowed_fork", facts({ side: "black", fenBefore: "6k1/1q3ppp/8/3N4/8/8/5PPP/3R2K1 b - - 0 1", played: "Qc8", better: [line(["Qb8"])], refutation: line(["Ne7+", "Kf8", "Nxc8"]) })],
    ["losing_capture", facts({ side: "white", fenBefore: "3r2k1/pp3ppp/2p5/3p4/8/2P1P3/PP3PPP/3R2K1 w - - 0 1", played: "Rxd5", better: [line(["Kf1"])], refutation: line(["cxd5", "Kf1"]) })],
    ["free_piece", facts({ side: "white", fenBefore: "6k1/5ppp/4r3/8/1b1Q4/8/5PPP/6K1 w - - 0 1", played: "h3", better: [line(["Qxb4", "h6"])], refutation: line(["Bf8"]) })],
    ["missed_fork", facts({ side: "white", fenBefore: "2q3k1/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 1", played: "h3", better: [line(["Ne7+", "Kf8", "Nxc8", "h6"])], refutation: line(["Qe8"]) })],
    ["missed_tactic", facts({ side: "white", fenBefore: "3q4/5ppp/3k4/8/8/8/5PPP/R5K1 w - - 0 1", played: "h3", better: [line(["Rd1+", "Kc5", "Rxd8", "h6"])], refutation: line(["Kc7"]) })],
    ["missed_mate", facts({ side: "white", fenBefore: "6k1/p4ppp/8/8/8/8/1r3PPP/3R2K1 w - - 0 1", played: "h3", better: [line(["Rd8#"], 100, 1)], refutation: line(["h6"]) })],
  ])("calls it %s", (theme, f) => expect(themeOf(f)).toBe(theme));
  // Mistakes from real games that the first rules named wrongly.
  it.each([
    ["a piece lost after a quiet reply", "overlooked_tactic", facts({ side: "white", fenBefore: "r1bq1rk1/3p1npp/1p6/p1Q5/8/P4N2/1P1N1PPP/2R2RK1 w - - 0 19", played: "Qc4", better: [line("Qd4 Bb7 Rfe1 Bc6 h4 a4 Rc3 b5 h5 Re8 Ne4 Re6".split(" "))], refutation: line("Ba6 Qd4 Bxf1 Rxf1 d5 Rd1 Rc8 Nf1 Ng5 Nxg5 Qxg5 Ne3".split(" ")) })],
    ["an attack on the king", "king_safety", facts({ side: "black", fenBefore: "r1b2rk1/1p3p1p/p1q1pP2/2pp1nN1/2P5/3P4/PP3PPP/R2Q1RK1 b - - 0 15", played: "Kh8", better: [line("e5 Qh5 h6 cxd5 Qxf6 Ne4 Qg6 Qxg6+ fxg6 Nxc5 b6 Na4".split(" "))], refutation: line("Qh5 h6 f4 Qb6 Nxf7+ Kh7 g4 Qc7 Ng5+ Kh8 gxf5 Rxf6".split(" ")) })],
    ["a missed pawn", "free_piece", facts({ side: "white", phase: "opening", ply: 6, fenBefore: "rnbqkbnr/ppp2ppp/8/4p3/3pP3/3P1N2/PPP2PPP/RNBQKB1R w KQkq - 0 4", played: "Nbd2", better: [line("Nxe5 Ne7 f4 Nec6 Nf3 Be7 Be2 f5 O-O O-O c3 Kh8".split(" "))], refutation: line("f6 Be2 Nh6 O-O Nf7 Ne1 Be6 c3 c5 cxd4 cxd4 Bg4".split(" ")) })],
    ["a missed pawn that hardly mattered", "other", facts({ side: "white", ply: 6, winBefore: 60, winAfter: 50, fenBefore: "rnbqkbnr/ppp2ppp/8/4p3/3pP3/3P1N2/PPP2PPP/RNBQKB1R w KQkq - 0 4", played: "Nbd2", better: [line(["Nxe5", "Be6", "Nf3"])], refutation: line(["f6", "Be2"]) })],
    ["a bishop given up for two pawns", "losing_capture", facts({ side: "white", fenBefore: "5rk1/5pp1/7p/8/8/4B3/3Q1PPP/6K1 w - - 0 1", played: "Bxh6", better: [line(["h3", "Rd8"])], refutation: line(["gxh6", "Qxh6", "f6", "h3"]) })],
    ["a queen left untaken, though a pawn was lost as well", "free_piece", facts({ side: "black", phase: "endgame", fenBefore: "4k3/p3n3/6Q1/8/8/8/6PP/R5K1 b - - 0 1", played: "Kd8", better: [line(["Nxg6", "Rxa7"])], refutation: line(["Rxa7", "Nxg6", "h3"]) })],
    ["a piece taken with the wrong piece", "other", facts({ side: "white", fenBefore: "3r2k1/5ppp/8/8/3P4/2N5/4bPPP/3Q2K1 w - - 0 1", played: "Qxe2", better: [line(["Nxe2", "h6", "h3"])], refutation: line(["Rxd4", "h3"]) })],
    ["a pawn that falls much later", "other", facts({ side: "white", fenBefore: "3r2k1/5ppp/8/8/3P4/2N5/5PPP/3R2K1 w - - 0 1", played: "h3", better: [line(["d5", "h6"])], refutation: line(["h6", "Kh2", "Kh7", "g3", "Rxd4", "Rxd4", "g6", "Rd1"]) })],
  ])("names %s", (_, theme, f) => expect(themeOf(f)).toBe(theme));
  it.each([
    ["development", facts({ side: "white", phase: "opening", ply: 4, fenBefore: "rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3", played: "Qg4", better: [line(["Nc3", "Nc6"])], refutation: line(["Nf6", "Qf3"]) })],
    ["passive_plan", facts({ side: "white", fenBefore: "r4rk1/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R4RK1 w - - 0 1", played: "h3", better: [line(["Rad1", "Rad8"])], refutation: line(["Rad8"]) })],
  ])("still finds %s", (theme, f) => expect(themeOf(f)).toBe(theme));
  it("does not call a loose attacker a fork", () => {
    const p = play("2q3k1/4bppp/8/3N4/8/8/5PPP/6K1 w - - 0 1", ["Nxe7+"])!;
    expect(isFork(p.steps[0])).toBe(true);
    const q = play("2q2bk1/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1", ["Ne7+"])!;
    expect(isFork(q.steps[0])).toBe(false);
  });
});

describe("the move checker", () => {
  const f: MomentFacts = { ...facts({ side: "white", fenBefore: "2q3k1/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 1", played: "h3", better: [line(["Ne7+", "Kf8", "Nxc8"])], refutation: line(["Qe8"]) }), theme: "missed_fork" };
  const fens = knownPositions(f);
  it.each(["The knight on e7 hits the king.", "Play Ne7+ and take the queen.", "White's knight on d5 is strong.", "Try to find a mate here.", "There is no checkmate yet."])("accepts: %s", (t) => expect(checkText(t, fens)).toEqual([]));
  it.each(["Play Nb7 at once.", "The bishop on c4 helps.", "Black's knight on d5 is strong.", "This leads to checkmate.", "Your king is mated.", "It is mate in two.", "The f7 rook is loose."])("rejects: %s", (t) => expect(checkText(t, fens)).toHaveLength(1));
  it("limits notation", () => expect(checkText("Ne7+ Kf8 Nxc8", fens, { maxMoves: 1 })).toHaveLength(1));
  it("rejects arrows from empty squares", () => expect(checkMarks([{ from: "a5", to: "a6", kind: "good" }], [], fens[0])).toHaveLength(1));
});

it("calls something a pattern only when it repeats across games", () => {
  const make = (gameId: string, ply: number, theme: MomentFacts["theme"]): Moment => ({ id: `${gameId}-${ply}`, gameId, explanation: null, facts: { ...facts({ side: "white", fenBefore: "", played: "" }), ply, theme } });
  const games = ["a", "b", "c"].map((id) => ({ id, graph: [50, 90, 10], result: "0-1", side: "white" as const, opening: "Italian Game: Two Knights" }));
  const r = buildReport(games, [make("a", 1, "allowed_fork"), make("a", 3, "allowed_fork"), make("b", 1, "allowed_fork"), make("c", 1, "endgame"), make("c", 2, "endgame"), make("c", 3, "endgame")]);
  expect(r.patterns.map((p) => p.theme)).toEqual(["allowed_fork"]);
  expect(r.patterns[0]).toMatchObject({ count: 3, games: 2 });
  expect(r.once.map((p) => p.theme)).toEqual(["endgame"]);
  expect(buildReport(games, [make("a", 1, "other"), make("b", 1, "other"), make("c", 1, "other")])).toMatchObject({ patterns: [], once: [], other: 3 });
  expect(r.leads).toEqual({ had: 3, slipped: 3 });
  expect(r.openings).toEqual([{ name: "Italian Game", side: "white", games: 3, score: 0 }]);
});
