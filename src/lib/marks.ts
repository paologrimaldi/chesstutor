import type { Arrow, Extras, Highlight } from "./types";

/** Everything drawn on top of a position, without its caption and moves. */
export const marksOf = (f: { arrows: Arrow[]; squares: Highlight[] } & Extras) =>
  ({ arrows: f.arrows, squares: f.squares, routes: f.routes, focus: f.focus, labels: f.labels });
