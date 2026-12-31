import type { Label } from "./types";

// Where the small paper labels go, on the grid of 800 by 800 used by the board marks.

export type Pin = Label & { x: number; y: number; w: number; h: number; from: [number, number]; to: [number, number] };
type Pt = [number, number];
type Box = [left: number, top: number, right: number, bottom: number];

const H = 50;
/** On the wooden frame, above the pieces of the top row. */
const FRAME = -H - 14;
/** Where a label's top may be: on the board, or on the frame above and below it. */
const ROWS = [FRAME, ...Array.from({ length: (800 - H) / 25 + 1 }, (_, i) => i * 25), 806];
/** Wide enough for the text at the size set by .pin in globals.css. */
const widthOf = (text: string) => Math.round(text.length * 16.5 + 40);
const cut = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const around = ([x, y]: Pt, r: number): Box => [x - r, y - r, x + r, y + r];

/** The line from a label to the edge of its square. */
function tieOf([left, top, right, bottom]: Box, target: Pt): { from: Pt; to: Pt } {
  const from: Pt = [Math.min(Math.max(target[0], left + 20), right - 20), Math.min(Math.max(target[1], top + 8), bottom - 8)];
  const [dx, dy] = [from[0] - target[0], from[1] - target[1]], reach = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
  return { from, to: [target[0] + (dx / reach) * Math.min(46, reach), target[1] + (dy / reach) * Math.min(46, reach)] };
}

/** Puts every label on the nearest free spot, away from marked squares and arrows where it can. A label never covers a piece: when the board is full it goes on the frame. */
export function placePins(labels: Label[], spot: (square: string) => Pt, pieces: string[], lines: Pt[][], lit: string[] = []): Pin[] {
  // Tall pieces rise above their square.
  const men = pieces.map((s): Box => { const [x, y] = spot(s); return [x - 44, y - 62, x + 44, y + 46]; });
  const inside = ([x, y]: Pt, b: Box) => x > b[0] && x < b[2] && y > b[1] && y < b[3];
  const strokes = lines.flatMap((l) => l.slice(1).flatMap((b, i) => Array.from({ length: 13 }, (_, k): Pt => [l[i][0] + ((b[0] - l[i][0]) * k) / 12, l[i][1] + ((b[1] - l[i][1]) * k) / 12])));
  const placed: Box[] = [];
  return labels.map((label) => {
    const w = widthOf(label.text), target = spot(label.square);
    let best: { cost: number; box: Box } | null = null;
    for (const top of ROWS) for (let left = 0; left <= Math.max(0, 800 - w); left += 25) {
      const box: Box = [left, top, left + w, top + H];
      if (men.some((m) => cut(box, m)) || placed.some((p) => cut(box, [p[0] - 14, p[1] - 14, p[2] + 14, p[3] + 14]))) continue;
      const near: Pt = [Math.min(Math.max(target[0], left), left + w), Math.min(Math.max(target[1], top), top + H)];
      const cost = Math.hypot(near[0] - target[0], near[1] - target[1]) + Math.abs(left + w / 2 - target[0]) * 0.15
        + (cut(box, around(target, 50)) ? 120 : 0) + (top < 0 || top > 800 ? 40 : 0) + lit.filter((s) => cut(box, around(spot(s), 48))).length * 70 + strokes.filter(([x, y]) => x > left - 8 && x < left + w + 8 && y > top - 8 && y < top + H + 8).length * 25;
      if (best && cost >= best.cost) continue;
      // The line to the square should not run through another piece either.
      const tie = tieOf(box, target);
      const crossed = men.filter((m) => !inside(target, m) && Array.from({ length: 21 }, (_, k): Pt => [tie.from[0] + ((tie.to[0] - tie.from[0]) * k) / 20, tie.from[1] + ((tie.to[1] - tie.from[1]) * k) / 20]).some((p) => inside(p, m))).length;
      if (!best || cost + crossed * 250 < best.cost) best = { cost: cost + crossed * 250, box };
    }
    // Only a third label on a full board gets here, and the board never shows more than two.
    const [x, y] = best?.box ?? [0, FRAME];
    placed.push([x, y, x + w, y + H]);
    return { ...label, x, y, w, h: H, ...tieOf([x, y, x + w, y + H], target) };
  });
}
