import { afterAll, describe, expect, it } from "vitest";
import { checkMarks, checkText } from "@/lib/checker";
import { CONCEPTS } from "@/lib/concepts";
import { finished, stockfish, stopEngines, winChance } from "@/lib/engine";
import { play, toMove } from "@/lib/position";
import { THEMES, type Theme } from "@/lib/types";

afterAll(stopEngines);
const themes = Object.keys(THEMES) as Theme[];

/** Winning chance for the side the lesson is told to. */
async function chance(fen: string, view: "white" | "black") {
  const end = finished(fen);
  const mover = end ? (end.mate === 0 ? 0 : 50) : winChance((await stockfish(fen, { nodes: 150_000 }))[0]);
  return toMove(fen) === view ? mover : 100 - mover;
}

describe.each(themes)("lesson %s", (theme) => {
  const c = CONCEPTS[theme];
  it("shows only legal moves, with marks and words that match the board", () => {
    const fens = c.frames.map((f) => { const p = play(c.fen, f.path); expect(p, f.path.join(" ")).not.toBeNull(); return p!.fen; });
    c.frames.forEach((f, i) => {
      expect(checkMarks(f.arrows, f.squares, fens[i])).toEqual([]);
      expect(checkText(f.caption, fens)).toEqual([]);
    });
  });
});

// What Stockfish must agree with: the move that goes wrong, or the move that goes right.
const WRONG: [Theme, number][] = [["hanging_piece", 1], ["allowed_fork", 1], ["overlooked_tactic", 1], ["allowed_mate", 1], ["losing_capture", 1]];
const RIGHT: Theme[] = ["free_piece", "missed_fork", "missed_tactic", "missed_mate", "king_safety", "passive_plan", "endgame", "missed_break"];

it.each(WRONG)("Stockfish agrees that the mistake in %s is a mistake", async (theme) => {
  const c = CONCEPTS[theme];
  const mistake = c.frames.find((f) => f.path.length)!.path.slice(0, 1);
  const [before, after] = await Promise.all([chance(c.fen, c.view), chance(play(c.fen, mistake)!.fen, c.view)]);
  expect(before - after).toBeGreaterThan(15);
});
it.each(RIGHT)("Stockfish agrees that the good move in %s is good", async (theme) => {
  const c = CONCEPTS[theme];
  const good = c.frames.find((f) => f.path.length)!.path.slice(0, 1);
  const [before, after] = await Promise.all([chance(c.fen, c.view), chance(play(c.fen, good)!.fen, c.view)]);
  expect(before - after).toBeLessThan(4);
});

// These lessons compare a tempting move with a better one, in the last picture.
it.each(["helpful_trade", "skipped_trade", "early_push", "chased_piece", "wrong_square"] as Theme[])("Stockfish prefers the last picture in %s", async (theme) => {
  const c = CONCEPTS[theme];
  const [tempting, better] = await Promise.all([c.frames[1], c.frames.at(-1)!].map((f) => chance(play(c.fen, f.path.slice(0, 1))!.fen, c.view)));
  expect(better - tempting).toBeGreaterThan(4);
});
