/** Strengths the tutor can play at, on the Lichess scale. */
export const LEVELS = [800, 1000, 1200, 1400, 1600, 1800, 2000, 2200];
export const MIN_LEVEL = LEVELS[0];
export const MAX_LEVEL = LEVELS.at(-1)!;
export const nearestLevel = (elo: number) => LEVELS.reduce((a, b) => (Math.abs(b - elo) < Math.abs(a - elo) ? b : a));
