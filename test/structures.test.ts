import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { GUIDES } from "@/lib/openingGuides";
import { play } from "@/lib/position";
import { describeStructure, structureOf } from "@/lib/structures";

const START = new Chess().fen();
const after = (moves: string) => structureOf(play(START, moves.split(" "))!.fen);

it.each([
  ["e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3", "french_chain", "white"],
  ["d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7", "kings_indian", "white"],
  ["d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O", "carlsbad", "white"],
  ["e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3", "carlsbad", "black"],
  ["d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Bb3 Nc6 Nc3 cxd4 exd4", "isolani", "white"],
  ["e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6 Bb5 Bd6 dxc5 Bxc5", "isolani", "black"],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5", "sicilian_hole", "white"],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6", "open_sicilian", "white"],
  ["e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4", "maroczy", "white"],
  ["d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4", "benoni", "white"],
  ["e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6", "wall", "white"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3", "triangle", "white"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6", "slow_e4e5", "white"],
  ["e4 e6 d4 d5 exd5 exd5", "symmetrical", "white"],
  ["e4 e5 Nf3 d6 d4 exd4 Nxd4", "space_edge", "white"],
  ["e4 c5 Nf3 Nc6 Bc4 e6 O-O Nf6 d3 Be7", "quiet_sicilian", "white"],
  ["e4 e6 Nc3 Bb4 e5", "wedge", "white"],
  ["e4 b6 d4 Bb7 Nc3 e6", "full_centre", "white"],
])("%s is %s", (moves, key, owner) => {
  expect(after(moves)).toMatchObject({ key, owner });
});

it("has no name for a position before the centre is formed", () => {
  expect(structureOf(START)).toBeNull();
  expect(after("d4 Nf6")).toBeNull();
});

it("turns the squares round when Black owns the structure", () => {
  const white = describeStructure("isolani", "white").plans, black = describeStructure("isolani", "black").plans;
  expect(white.white.breaks).toEqual(["d5"]);
  expect(black.black.breaks).toEqual(["d4"]);
  expect(black.black.aim).toContain("e4 or c4");
  expect(JSON.stringify([white, black])).not.toMatch(/[{][a-h]\d/);
});

it("names the structure that most opening plans lead to", () => {
  const named = GUIDES.flatMap((g) => [g.white, g.black].map((s) => structureOf(play(START, s.plan.frames[0].path)!.fen)));
  expect(named.filter(Boolean).length).toBeGreaterThan(named.length * 0.7);
});
