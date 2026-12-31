import { expect, test } from "vitest";
import { spot } from "@/components/BoardMarks";
import { placePins } from "@/lib/pins";

const place = (square: string, text: string, pieces: string[], view: "white" | "black" = "white") => placePins([{ square, text }], (s) => spot(s, view), pieces, [])[0];
const covers = (p: ReturnType<typeof place>, s: string, view: "white" | "black") => { const [x, y] = spot(s, view); return p.x < x + 44 && p.x + p.w > x - 44 && p.y < y + 46 && p.y + p.h > y - 62; };
const all = [..."abcdefgh"].flatMap((f) => [..."12345678"].map((r) => f + r));

test("a label never covers a piece and stays near its square", () => {
  const start = all.filter((s) => "1278".includes(s[1]));
  for (const view of ["white", "black"] as const) for (const square of all) {
    const p = place(square, "blocks the way", start, view);
    expect(start.filter((s) => covers(p, s, view))).toEqual([]);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x + p.w).toBeLessThanOrEqual(800);
  }
  const p = place("d4", "Your target", ["d4"]);
  expect(Math.abs(p.y + 25 - 450) + Math.abs(p.x + p.w / 2 - 350)).toBeLessThan(260);
});

test("the line to the square goes around other pieces when it can", () => {
  // Castled-king squares: the g7 and f7 pawns stand between g8 and most of the free board.
  const pieces = ["f7", "g7", "h7", "f8", "a1"];
  for (const view of ["white", "black"] as const) {
  const p = place("g8", "king goes here", pieces, view);
  const crossed = pieces.filter((s) => { const [x, y] = spot(s, view); return Array.from({ length: 21 }, (_, k) => [p.from[0] + ((p.to[0] - p.from[0]) * k) / 20, p.from[1] + ((p.to[1] - p.from[1]) * k) / 20]).some(([a, b]) => Math.abs(a - x) < 40 && b > y - 50 && b < y + 40); });
  expect(crossed).toEqual([]);
  }
});

test("a label goes on the frame when the board is full", () => {
  for (const square of ["e2", "e4", "e8"]) for (const view of ["white", "black"] as const) {
    const { y, h } = place(square, "Your target", all, view);
    expect(y + h <= 0 || y >= 800).toBe(true);
  }
});

test("two labels do not cover each other", () => {
  const [a, b] = placePins([{ square: "e5", text: "blocks e5" }, { square: "d5", text: "Your target" }], (s) => spot(s, "white"), ["e5", "d5"], []);
  expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
});
