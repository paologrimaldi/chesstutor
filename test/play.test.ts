import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Chess } from "chess.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { stopEngines, Uci } from "@/lib/engine";
import { hintFor, keepMove, playMove, resign, startGame, stateOf, takeBack } from "@/lib/game";
import { nudge } from "@/lib/nudges";
import { bookMoves } from "@/lib/openings";
import { draw, opponentMove } from "@/lib/opponent";
import { getGame, getLive, listGames, listMoments, saveLive, upsertPlayer } from "@/lib/store";
import type { Coaching, Player, Side } from "@/lib/types";

const dir = mkdtempSync(path.join(tmpdir(), "play-"));
let player: Player;
beforeAll(async () => {
  process.env.CHESS_TUTOR_DATA = dir;
  delete process.env.DATABASE_URL;
  delete process.env.MAIA_COMMAND;
  player = await upsertPlayer({ name: "Ann", chesscom: null, lichess: null });
});
afterAll(() => { stopEngines(); rmSync(dir, { recursive: true, force: true }); });

const begin = (coaching: Coaching, side: Side = "white") => startGame(player, { side, level: 1400, coaching });
/** Puts a game at a known position, as if these moves had been played. */
async function setUp(coaching: Coaching, sans: string[]) {
  const id = await begin(coaching);
  const { live } = (await getLive(id))!;
  Object.assign(live, { sans, wins: Array(sans.length + 1).fill(55), bests: Array(sans.length + 1).fill(null), marks: sans.map(() => null), moments: sans.map(() => null) });
  await saveLive(id, live);
  return id;
}
// White's queen can be taken by the knight after Qh5.
const QUEEN = ["e4", "e5", "Nc3", "Nf6"];

it("stops at a costly move before answering, and lets the player try again", async () => {
  const id = await setUp("all", QUEEN);
  const s = await playMove(id, 4, "Qh5");
  expect(s).toMatchObject({ paused: true, marks: [null, null, null, null, "mistake"] });
  expect(s.sans).toEqual([...QUEEN, "Qh5"]);
  expect(nudge(s.items[0].moment.facts)).toContain("knight on f6");
  await expect(playMove(id, 5, "Nxh5")).rejects.toThrow("moved on");
  expect((await takeBack(id)).sans).toEqual(QUEEN);
  const next = await playMove(id, 4, "Nf3");
  expect(next).toMatchObject({ paused: false });
  expect(next.sans).toHaveLength(6);
  // The mistake is remembered although it was taken back, and the game stays out of the lists until it is over.
  expect(await listMoments(id)).toHaveLength(1);
  expect((await listGames(player.id)).some((g) => g.id === id)).toBe(false);
  expect((await resign(id)).result).toBe("0-1");
  const saved = (await getGame(id))!;
  expect(saved).toMatchObject({ result: "0-1", source: "tutor" });
  expect(saved.graph).toHaveLength(6);
  const board = new Chess();
  board.loadPgn(saved.pgn);
  expect(board.history()).toEqual(next.sans);
  await expect(playMove(id, 6, "d4")).rejects.toThrow("over");
});

it("keeps two mistakes made on the same turn, and plays on when told to", async () => {
  const id = await setUp("all", QUEEN);
  await playMove(id, 4, "Qh5");
  await takeBack(id);
  await playMove(id, 4, "Qg4");
  const s = await keepMove(id);
  expect(s.sans).toHaveLength(6);
  expect(new Set(s.items.map((i) => i.moment.id)).size).toBe(2);
  expect(s.moments[4]).toBe(s.items[1].moment.id);
});

it("says nothing during the game when asked to wait until the end", async () => {
  const id = await setUp("end", QUEEN);
  const s = await playMove(id, 4, "Qh5");
  expect(s).toMatchObject({ paused: false, items: [], chance: false });
  expect(s.marks.every((m) => m === null)).toBe(true);
  const over = await resign(id);
  expect(over.items).toHaveLength(1);
});

it("ends the game at checkmate", async () => {
  const id = await setUp("all", ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6"]);
  const s = await playMove(id, 6, "Qxf7#");
  expect(s.result).toBe("1-0");
  expect((await getGame(id))!.graph!.at(-1)).toBe(100);
});

it("opens the game when the player is Black, refuses illegal moves and gives a legal hint", async () => {
  const id = await begin("all", "black");
  const s = (await stateOf(id))!;
  expect(s.sans).toHaveLength(1);
  await expect(takeBack(id)).rejects.toThrow("no move");
  await expect(playMove(id, 1, "Ke5")).rejects.toThrow("not legal");
  const hint = await hintFor(id);
  const board = new Chess();
  board.move(s.sans[0]);
  expect(board.move(hint)).toBeTruthy();
});

it("plays known openings, and weaker levels stray further", async () => {
  expect(bookMoves(["e4", "e5", "Nf3"]).has("Nc6")).toBe(true);
  expect(bookMoves([]).has(await opponentMove([], 1200))).toBe(true);
  const choices = [{ san: "a4", loss: 0 }, { san: "b4", loss: 10 }, { san: "c4", loss: 30 }];
  const best = (level: number) => Array.from({ length: 200 }, (_, i) => draw(choices, level, null, () => i / 200)).filter((m) => m === "a4").length;
  expect(best(2200)).toBeGreaterThan(best(1400));
  expect(best(1400)).toBeGreaterThan(best(800));
});

it("plays the move Maia draws, not the most likely one", async () => {
  // A stand-in that speaks the protocol described in the Maia-3 README. The real program has not been run here.
  const fake = path.join(dir, "maia.mjs");
  writeFileSync(fake, `import { createInterface } from "node:readline";
const sent = [];
createInterface({ input: process.stdin }).on("line", (l) => { sent.push(l);
  if (l === "uci") console.log("uciok"); if (l === "isready") console.log("readyok");
  if (l.startsWith("go")) { console.log("info depth 1 multipv 1 score cp 20 pv e2e4"); console.log(sent.includes("setoption name Elo value 1400") ? "bestmove d2d4" : "bestmove a2a3"); } });`);
  const maia = new Uci(process.execPath, [fake], "Maia");
  try { expect(await maia.pick(new Chess().fen(), { Elo: "1400" })).toBe("d4"); } finally { maia.stop(); }
});
