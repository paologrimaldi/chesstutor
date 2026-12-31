import type { Guide } from "@/lib/openingGuides";
import type { Side } from "@/lib/types";
import type { Chapter } from "./OpeningLesson";

const other = (s: Side): Side => (s === "white" ? "black" : "white");
const named = (s: Side) => (s === "white" ? "White" : "Black");

/** The stories a lesson can tell about one side of an opening: its plan first, because the moves serve the plan. */
export function chaptersFor(g: Guide, side: Side): Chapter[] {
  const t = g[side];
  const out: Chapter[] = [
    { key: `${side}-plan`, label: "The plan", view: side, frames: t.plan.frames, text: <>
      <h3>What {named(side)} is playing for</h3><p className="lead">{t.plan.aim}</p>
      <h3>Which pieces to keep</h3><p>{t.plan.trade}</p>
    </> },
    { key: `${side}-start`, label: "The first moves", view: side, frames: t.frames, text: <><h3>The idea</h3><p className="lead">{g.idea}</p><p className="rule">{t.rule}</p></> },
  ];
  if (g.trap) {
    const victim = g.trap.who === side;
    out.push({ key: `${side}-trap`, label: victim ? "A mistake to avoid" : "A mistake to punish", view: side, frames: g.trap.frames, text: <><h3>{g.trap.title}</h3><p className="lead">{victim ? `This is a mistake ${named(side)} often makes. Watch how quickly it goes wrong.` : `${named(other(side))} often goes wrong like this. Know how to answer it.`}</p></> });
  }
  return out;
}
