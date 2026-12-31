import { moveLabel } from "./position";
import type { Course, OpeningGroup, Share, Slip } from "./repertoire";

/** Points won, as a percentage. Null when no game has a result. */
export const percent = (s: Share): number | null => (s.scored ? Math.round((s.points / s.scored) * 100) : null);

/** One plain sentence or two on where games of this kind go wrong. */
export function diagnose(c: Course | null, s: Share, repeated: Slip[] = []): string {
  if (!c) return "There are too few analysed games here to say where they turn.";
  const ten = Math.round(c.ten), later = Math.round(c.later), won = percent(s);
  const few = c.games < 8 ? ` This rests on only ${c.games} games, so take it as a first sign.` : "";
  return verdict(c.where, ten, later, won, repeated[0]) + few;
}

function verdict(where: Course["where"], ten: number, later: number, won: number | null, slip?: Slip): string {
  // Good averages can hide one early move that keeps costing something.
  const move = slip && moveLabel(slip.ply, slip.played);
  switch (where) {
    case "opening": return `You are already worse after ten moves, with a ${ten}% winning chance on average. The first moves are the place to start.`;
    case "plan": return `You come out of the opening fine, at ${ten}%, but by move 25 you are down to ${later}%. ${move ? `Most of it goes in the plan after the opening, but ${move} already costs you something each time.` : "The moves are not the problem. The plan after them is."}`;
    case "later": return `You still stand well at move 25, with a ${later}% winning chance, yet you win only ${won}% of the points. These games slip later, not in the opening.`;
    default: return `You hold your own here: ${ten}% after ten moves and ${later}% at move 25. ${move ? `The early move to change first is ${move}.` : "Look for a better plan rather than new moves."}`;
  }
}

export function pushText(p: NonNullable<OpeningGroup["push"]>): string {
  const made = percent(p.made), missed = percent(p.missed);
  if (made === null || missed === null) return `You got a pawn to ${p.square} in ${p.made.games} of ${p.made.games + p.missed.games} games.`;
  return `When you got a pawn to ${p.square} you won ${made}% of the points (${p.made.games} games). When you did not, ${missed}% (${p.missed.games} games).`;
}

/** How much there is to gain: the biggest step down in these games, times how often they are played, plus what repeated mistakes cost. */
export const urgency = (g: OpeningGroup): number => {
  if (!g.course || g.course.where === "fine") return 0;
  const { ten, later } = g.course, won = percent(g) ?? later;
  return g.games * Math.max(0, 50 - ten, ten - later, later - won) / 100 + g.repeated.reduce((n, s) => n + (s.drop / 100) * s.times, 0);
};
