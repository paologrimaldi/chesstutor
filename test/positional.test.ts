import { expect, it } from "vitest";
import { checkHistory, checkText } from "@/lib/checker";
import { describeContacts, read, shifts } from "@/lib/positional";
import { passed, reality, restingPlace, routes, sizeOf } from "@/lib/study";
import { differ, styleFacts, styleOf } from "@/lib/style";
import { themeOf } from "@/lib/themes";
import { secondChance } from "@/lib/tutor";
import type { EngineLine } from "@/lib/types";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

it("finds nothing special in the starting position", () => {
  const r = read(START);
  for (const s of [r.w, r.b]) expect([s.isolated, s.doubled, s.backward, s.passed, s.outposts, s.badBishops, s.breaks]).toEqual([[], [], [], [], [], [], []]);
  expect(r.open).toEqual([]);
});
it("reads an isolated pawn, and files for both sides", () => {
  const r = read("r2q1rk1/pp2bppp/2n1b3/3p4/3N4/4B3/PP2BPPP/R2Q1RK1 w - - 0 1");
  expect(r.b.isolated).toEqual(["d5"]);
  expect(r.b.passed).toEqual(["d5"]);
  expect(r.open).toEqual(["c", "e"]);
  expect(r.halfOpen.w).toEqual(["d"]);
});
it("reads a backward pawn and the outpost in front of it", () => {
  // The knight on d5 stands before the pawn on d6, and no black pawn can ever reach c6 or e6.
  const r = read("r2q1rk1/pb3ppp/1p1p4/2pNp3/4P3/6P1/PP3PBP/R2Q1RK1 w - - 0 1");
  expect(r.b.backward).toEqual(["d6"]);
  expect(r.w.outposts).toContain("d5");
  expect(r.w.posted).toEqual([{ type: "n", square: "d5" }]);
});
it("reads a bishop shut in by its own chain, for Black as well", () => {
  const r = read("r1bqk2r/pp3ppp/2n1p3/2ppP3/3P4/2P2N2/PP3PPP/R1BQKB1R b KQkq - 0 1");
  expect(r.b.badBishops).toEqual(["c8"]);
  expect(r.b.breaks).toContainEqual({ from: "f7", to: "f6", hits: "e5" });
});
it("says what one side lost between two positions", () => {
  const good = "4k3/pp3ppp/8/8/8/8/PPP2PPP/4K3 w - - 0 1", bad = "4k3/pp3ppp/8/8/8/2P5/P1P2PPP/4K3 w - - 0 1";
  expect(shifts(bad, good, "white").map((s) => s.kind)).toContain("weak_pawns");
  expect(shifts(good, good, "white")).toEqual([]);
});
it("follows a piece over a line, and stops where the trades are over", () => {
  const line = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6", "dxc6", "O-O"];
  expect(routes(START, line, "white")).toEqual(["pawn e2-e4", "knight g1-f3", "bishop f1-b5-c6 (then traded or taken)", "king e1-g1"]);
  expect(restingPlace(START, line).at).toBe(9);
});
it("passes the move only when that is legal", () => {
  expect(passed(START)).toContain(" b ");
  expect(passed("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1")).toBeNull();
});
it("checks what is said about pawns and files", () => {
  const fens = ["r2q1rk1/pp2bppp/2n1b3/3p4/3N4/4B3/PP2BPPP/R2Q1RK1 w - - 0 1"];
  expect(checkText("The isolated pawn on d5 is stuck, and the open c-file is free.", fens)).toEqual([]);
  expect(checkText("The backward pawn on b7 is weak.", fens)).toHaveLength(1);
  expect(checkText("Use the open a-file.", fens)).toHaveLength(1);
});
it("names positional mistakes by what the moves show", () => {
  const line = (moves: string[], win = 50): EngineLine => ({ moves, win, cp: 0, mate: null });
  const base = { ply: 24, previousMove: null, winBefore: 60, winAfter: 48, opening: null, humanMoves: null, phase: "middlegame" as const, clock: null };
  const centre = (reply: string[]) => themeOf({ ...base, side: "black", fenBefore: "rnbqkbnr/pp1p1ppp/4p3/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3", played: "Nc6", better: [line(["cxd4", "Nxd4"])], refutation: line(reply) });
  expect(centre(["d5", "Na5"])).toBe("chased_piece");
  expect(centre(["Nc3", "Nf6"])).toBe("skipped_trade");
  expect(themeOf({ ...base, side: "black", fenBefore: "r1bq1rk1/pp1nppbp/3p2p1/8/2P1P3/2N1B3/PP1QBPPP/R4RK1 b - - 0 1", played: "Bxc3", better: [line(["b6", "Rad1"])], refutation: line(["Qxc3", "Re8"]) })).toBe("helpful_trade");
  expect(themeOf({ ...base, side: "white", fenBefore: "r2q1rk1/pb3ppp/1pn5/2p1p3/4P3/2NP2P1/PP3PBP/R2Q1RK1 w - - 0 1", played: "Nb5", better: [line(["Nd5", "Rc8"])], refutation: line(["Qd7", "Qb3"]) })).toBe("wrong_square");
});
it("says nothing about style from a handful of games", () => {
  expect(styleFacts(styleOf([{ pgn: "1. e4 e5 *", side: "white", graph: [50, 50], result: "*" }]))).toEqual([]);
});
it("keeps analysis apart from what happened", () => {
  for (const t of ["In the game, the queen trade cost you a pawn.", "You traded the bishop on g6.", "White took the knight."]) expect(checkHistory(t)).toHaveLength(1);
  for (const t of ["The queen takes back and hits the rook.", "It appears in 7 other moments in your games.", "Your king has not castled."]) expect(checkHistory(t)).toEqual([]);
  const f = { ply: 2, played: "Nf3" } as Parameters<typeof reality>[0];
  expect(reality(f, "1. e4 e5 2. Nf3 Nc6 3. Bb5 *")).toEqual(["Nf3", "Nc6", "Bb5"]);
  expect(reality(f, "")).toEqual([]);
});
it("counts the pieces before it accepts a claim about material", () => {
  const even = ["4k3/pp3ppp/8/8/8/8/PP3PPP/4K3 w - - 0 1"], up = ["4k3/pp3ppp/8/8/8/8/PP3PPP/2B1K3 w - - 0 1"];
  expect(checkText("You end a bishop up.", even)).toHaveLength(1);
  expect(checkText("You end a bishop up.", up, { side: "white" })).toEqual([]);
  expect(checkText("You end a bishop up.", up, { side: "black" })).toHaveLength(1);
  expect(checkText("The queen looks through your knight at e2.", up)).toEqual([]);
});
it("notices when the opponent did not punish the mistake", () => {
  const f = { ply: 1 } as Parameters<typeof secondChance>[0];
  expect(secondChance(f, { graph: [70, 30, 62] }, ["h5", "Be3"])).toContain("Be3");
  expect(secondChance(f, { graph: [70, 30, 31] }, ["h5", "Nf4"])).toBe("");
});
it("does not call a small sample a difference", () => {
  expect(differ({ games: 15, points: 6 }, { games: 16, points: 9 })).toBe(false);
  expect(differ({ games: 60, points: 18 }, { games: 60, points: 36 })).toBe(true);
});
it("puts the size of a mistake in words", () => {
  const l = (cp: number, win: number): EngineLine => ({ moves: [], cp, mate: null, win });
  expect(sizeOf({ best: l(-30, 47), played: l(-215, 31) })).toContain("serious mistake, worth about 2 pawns");
  expect(sizeOf({ best: l(60, 55), played: l(-10, 49) })).toBe("a small slip");
  expect(sizeOf({ best: l(500, 86), played: l(-300, 25) })).toContain("turned the game");
});
it("lists who already attacks and guards a pawn", () => {
  const t = describeContacts("r3kb1r/1bqn2pp/p1n1p3/1pppP3/3P4/PBN5/1PPBN1PP/R2Q1RK1 b kq - 0 13");
  expect(t).toMatch(/White pawn e5: attacked by (?=.*queen c7)(?=.*knight d7)(?=.*knight c6)[^;]*; guarded by pawn d4\./);
});
