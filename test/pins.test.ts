import { expect, test } from "vitest";
import { spot } from "@/components/BoardMarks";
import { placePins } from "@/lib/pins";

const place = (square: string, text: string, pieces: string[], view: "white" | "black" = "white") => placePins([{ square, text }], (s) => spot(s, view), pieces, [])[0];
const covers = (p: ReturnType<typeof place>, s: string, view: "white" | "black") => { const [x, y] = spot(s, view); return p.x < x + 44 && p.x + p.w > x - 44 && p.y < y + 44 && p.y + p.h > y - 44; };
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

test("a label goes on the frame when the board is full", () => {
  expect(place("e4", "Your target", all).y).toBeLessThan(0);
});

test("two labels do not cover each other", () => {
  const [a, b] = placePins([{ square: "e5", text: "blocks e5" }, { square: "d5", text: "Your target" }], (s) => spot(s, "white"), ["e5", "d5"], []);
  expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
});
