import { afterAll, describe, expect, it } from "vitest";
import { analyzeGame } from "@/lib/analyze";
import { checkMarks, checkText, knownPositions } from "@/lib/checker";
import { parseSearch, stopEngines } from "@/lib/engine";
import { fromPgn, splitPgn } from "@/lib/importers";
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
  it.each(["The knight on e7 hits the king.", "Play Ne7+ and take the queen.", "White's knight on d5 is strong."])("accepts: %s", (t) => expect(checkText(t, fens)).toEqual([]));
  it.each(["Play Nb7 at once.", "The bishop on c4 helps.", "Black's knight on d5 is strong.", "This leads to checkmate.", "The f7 rook is loose."])("rejects: %s", (t) => expect(checkText(t, fens)).toHaveLength(1));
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
  expect(r.leads).toEqual({ had: 3, slipped: 3 });
  expect(r.openings).toEqual([{ name: "Italian Game", side: "white", games: 3, score: 0 }]);
});
