import type { Game, Moment, Phase, Theme } from "./types";

export type Pattern = {
  theme: Theme; count: number; games: number;
  /** Sum of winning chance given away, in whole games: 1 means a full point. */
  cost: number;
  examples: string[];
};
export type Report = {
  games: number;
  patterns: Pattern[];
  /** Mistakes that fit no pattern. */
  other: number;
  /** Seen too rarely to call a pattern. */
  once: Pattern[];
  phases: Record<Phase, number>;
  /** Mistakes made with under a tenth of the starting time left, out of mistakes where the clock is known. */
  lowClock: { low: number; known: number };
  /** Games where the player was clearly winning at some point, and how many of those were not won. */
  leads: { had: number; slipped: number };
  openings: { name: string; side: "white" | "black"; games: number; score: number }[];
};

type Scanned = Pick<Game, "id" | "graph" | "result" | "side" | "opening"> & Partial<Pick<Game, "source">>;

export const pointsFor = (g: Pick<Game, "result" | "side">): number | null =>
  g.result === "1/2-1/2" ? 0.5 : g.result === "1-0" ? (g.side === "white" ? 1 : 0) : g.result === "0-1" ? (g.side === "black" ? 1 : 0) : null;

export function buildReport(games: Scanned[], moments: Moment[]): Report {
  const scanned = games.filter((g) => g.graph);
  const byTheme = new Map<Theme, Moment[]>();
  const phases: Report["phases"] = { opening: 0, middlegame: 0, endgame: 0 };
  let other = 0;
  const lowClock = { low: 0, known: 0 };
  for (const m of moments) {
    const { theme } = m.facts;
    if (theme === "other") other++;
    else byTheme.set(theme, [...(byTheme.get(theme) ?? []), m]);
    phases[m.facts.phase]++;
    if (m.facts.clock) {
      lowClock.known++;
      if (m.facts.clock.left < m.facts.clock.start / 10) lowClock.low++;
    }
  }
  const lossOf = (m: Moment) => (m.facts.winBefore - m.facts.winAfter) / 100;
  const all: Pattern[] = [...byTheme].map(([theme, list]) => ({
    theme, count: list.length, games: new Set(list.map((m) => m.gameId)).size,
    cost: list.reduce((s, m) => s + lossOf(m), 0),
    examples: [...list].sort((a, b) => lossOf(b) - lossOf(a)).map((m) => m.id),
  })).sort((a, b) => b.cost - a.cost);

  const leads = { had: 0, slipped: 0 };
  const openings = new Map<string, { name: string; side: "white" | "black"; games: number; score: number }>();
  for (const g of scanned) {
    // Moves can be taken back against the tutor, so those results say little about the player.
    if (g.source === "tutor") continue;
    const points = pointsFor(g);
    if (points === null) continue;
    if (Math.max(...g.graph!) >= 85) {
      leads.had++;
      if (points < 1) leads.slipped++;
    }
    if (g.opening) {
      const name = g.opening.split(":")[0];
      const key = `${g.side} ${name}`;
      const o = openings.get(key) ?? { name, side: g.side, games: 0, score: 0 };
      o.games++;
      o.score += points;
      openings.set(key, o);
    }
  }
  const isPattern = (p: Pattern) => p.count >= 3 && p.games >= 2;
  return {
    games: scanned.length, patterns: all.filter(isPattern), once: all.filter((p) => !isPattern(p)), phases, lowClock, leads, other,
    openings: [...openings.values()].filter((o) => o.games >= 3).sort((a, b) => b.games - a.games).slice(0, 6),
  };
}
