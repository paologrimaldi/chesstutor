import type { Label } from "./types";

// Where the small paper labels go, on the grid of 800 by 800 used by the board marks.

export type Pin = Label & { x: number; y: number; w: number; h: number; from: [number, number]; to: [number, number] };
type Pt = [number, number];
type Box = [left: number, top: number, right: number, bottom: number];

const H = 50;
/** Wide enough for the text at the size set by .pin in globals.css. */
const widthOf = (text: string) => Math.round(text.length * 16.5 + 40);
const cut = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const around = ([x, y]: Pt, r: number): Box => [x - r, y - r, x + r, y + r];

/** Puts every label on the nearest free spot, away from marked squares and arrows where it can. A label never covers a piece: when the board is full it goes on the frame. */
export function placePins(labels: Label[], spot: (square: string) => Pt, pieces: string[], lines: Pt[][], lit: string[] = []): Pin[] {
  const men = pieces.map((s) => around(spot(s), 44));
  const strokes = lines.flatMap((l) => l.slice(1).flatMap((b, i) => Array.from({ length: 13 }, (_, k): Pt => [l[i][0] + ((b[0] - l[i][0]) * k) / 12, l[i][1] + ((b[1] - l[i][1]) * k) / 12])));
  const placed: Box[] = [];
  return labels.map((label) => {
    const w = widthOf(label.text), target = spot(label.square);
    let best: { cost: number; box: Box } | null = null;
    for (let top = -H - 6; top <= 800 - H; top += top < 0 ? H + 6 : 25) for (let left = 0; left <= Math.max(0, 800 - w); left += 25) {
      const box: Box = [left, top, left + w, top + H];
      if (men.some((m) => cut(box, m)) || placed.some((p) => cut(box, [p[0] - 14, p[1] - 14, p[2] + 14, p[3] + 14]))) continue;
      const near: Pt = [Math.min(Math.max(target[0], left), left + w), Math.min(Math.max(target[1], top), top + H)];
      const cost = Math.hypot(near[0] - target[0], near[1] - target[1]) + Math.abs(left + w / 2 - target[0]) * 0.15
        + (cut(box, around(target, 50)) ? 120 : 0) + lit.filter((s) => cut(box, around(spot(s), 48))).length * 70 + strokes.filter(([x, y]) => x > left - 8 && x < left + w + 8 && y > top - 8 && y < top + H + 8).length * 25;
      if (!best || cost < best.cost) best = { cost, box };
    }
    // Only a third label on a full board gets here, and the board never shows more than two.
    const [x, y] = best?.box ?? [0, -H - 6];
    placed.push([x, y, x + w, y + H]);
    const from: Pt = [Math.min(Math.max(target[0], x + 20), x + w - 20), Math.min(Math.max(target[1], y + 8), y + H - 8)];
    const [dx, dy] = [from[0] - target[0], from[1] - target[1]], reach = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
    return { ...label, x, y, w, h: H, from, to: [target[0] + (dx / reach) * Math.min(46, reach), target[1] + (dy / reach) * Math.min(46, reach)] };
  });
}
