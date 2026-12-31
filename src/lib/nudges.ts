import { NAMES, play } from "./position";
import type { MomentFacts, Theme } from "./types";

const MISSED: (Theme | "other")[] = ["free_piece", "missed_fork", "missed_tactic", "missed_mate"];
const ALLOWED: (Theme | "other")[] = ["hanging_piece", "allowed_fork", "overlooked_tactic", "allowed_mate", "losing_capture"];

/** What the tutor says when it stops a game: the piece to look at in this position, without giving the move away. */
export function nudge(f: MomentFacts): string {
  const best = play(f.fenBefore, f.better[0].moves.slice(0, 1))!.steps[0].move;
  const reply = play(f.fenBefore, [f.played, ...f.refutation.moves.slice(0, 1)])!.steps[1]?.move;
  const mine = `your ${NAMES[best.piece]} on ${best.from}`;
  if (ALLOWED.includes(f.theme) && reply) {
    const theirs = `the tutor’s ${NAMES[reply.piece]} on ${reply.from}`;
    return f.theme === "allowed_mate" ? `Your king is in danger. Start with ${theirs}: what does it threaten now?`
      : f.theme === "losing_capture" ? `Count the exchange to the end, starting with ${theirs}.`
      : `Now look at ${theirs}. What can it do to you?`;
  }
  if (MISSED.includes(f.theme)) return f.theme === "missed_mate" ? `The other king was in reach. What could ${mine} do?` : `There was something to win. What could ${mine} do?`;
  return `No piece is lost at once, but the position turns against you. The better plan began with ${mine}. What was it for?`;
}
