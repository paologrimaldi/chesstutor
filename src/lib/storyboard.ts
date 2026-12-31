import { describeMove, material, play } from "./position";
import { settledAt } from "./themes";
import { themeName, type Frame, type MomentFacts, type Scene } from "./types";

/** The richer marks of a picture. Empty while the pieces are still moving. */
export const sceneOf = (f: Scene | null): Scene => ({ routes: f?.routes ?? [], focus: f?.focus ?? [], labels: f?.labels ?? [] });

const lossWords = (points: number) =>
  points >= 9 ? "about a queen" : points >= 5 ? "about a rook" : points >= 3 ? "about a knight or bishop" : points === 2 ? "two pawns" : "a pawn";

/** What to call a moment on screen. Mistakes outside every pattern are described by what they cost. */
export function momentName(f: MomentFacts): string {
  if (f.theme !== "other") return themeName(f.theme);
  const bad = play(f.fenBefore, [f.played, ...f.refutation.moves])!.steps;
  const lost = material(f.fenBefore, f.side) - material(bad[settledAt(bad)].fen, f.side);
  return lost >= 1 ? `Loses ${lossWords(lost)}` : f.phase === "opening" ? "Weaker opening move" : "Gives your opponent the better position";
}

/** Pictures built from the engine's lines alone, shown until the tutor has explained the moment. */
export function autoFrames(f: MomentFacts): Frame[] {
  const bad = play(f.fenBefore, [f.played, ...f.refutation.moves])!.steps;
  const good = play(f.fenBefore, f.better[0].moves)!.steps;
  const you = f.side === "white" ? "White" : "Black";
  const say = (i: number, steps: typeof bad) => {
    const words = describeMove(steps[i].move);
    return words.startsWith(you) ? `Your ${words.slice(you.length + 1)}` : `Your opponent's ${words.slice(6)}`;
  };
  const castle = (s: string) => s.replace("Your castles", "You castle").replace("Your opponent's castles", "Your opponent castles");
  const at = (i: number) => [f.played, ...f.refutation.moves].slice(0, i + 1);
  const m = bad[0].move;
  const frames: Frame[] = [
    { path: at(0), arrows: [], squares: [{ square: m.from, kind: "idea" }, { square: m.to, kind: "idea" }], caption: `What you played. ${castle(say(0, bad))}.` },
  ];
  if (bad[1]) {
    const r = bad[1].move;
    frames.push({ path: at(1), arrows: [], squares: [{ square: r.from, kind: "danger" }, { square: r.to, kind: "danger" }], caption: `The answer. ${castle(say(1, bad))}.` });
    const end = settledAt(bad);
    const lost = material(f.fenBefore, f.side) - material(bad[end].fen, f.side);
    if (end > 1) {
      const over = bad[end].move.san.endsWith("#");
      const last = bad[end].move;
      frames.push({
        path: at(end), arrows: [], squares: [{ square: last.to, kind: "danger" }],
        caption: over ? "Best play for both sides ends in checkmate." : lost >= 1 ? `A few moves later you are down ${lossWords(lost)}.` : "A few moves later your position is harder to play.",
      });
    }
  }
  const b = good[0].move;
  frames.push({
    path: [], arrows: [{ from: b.from, to: b.to, kind: "good" }], squares: [{ square: b.to, kind: "good" }],
    caption: `Go back one move. Better was this. ${castle(say(0, good))}.`,
  });
  return frames;
}

const CHANCES: MomentFacts["theme"][] = ["free_piece", "missed_fork", "missed_tactic", "missed_mate"];

/** The one picture that stands for a moment in a list: the chance that was missed, or the answer that hurt. */
export function coverFrame(f: MomentFacts): Frame {
  const frames = autoFrames(f);
  return CHANCES.includes(f.theme) ? frames.at(-1)! : frames[1];
}
