"use client";
import { useEffect, useId, useRef } from "react";
import { placePins } from "@/lib/pins";
import type { Arrow, Extras, Highlight, Mark, Route } from "@/lib/types";

// Everything drawn over the board to explain it, on a grid of 800 by 800. The marks appear one after
// the other, in the order they are given, so the eye follows the idea instead of facing it all at once.

type View = "white" | "black";
type Pt = [number, number];
const COLOR: Record<Mark, [string, string]> = { good: ["#3fe0a0", "#0b8a5a"], danger: ["#ff7a5c", "#c3200f"], idea: ["#ffe08a", "#e79a00"] };
const DRAW = 0.45;
const SQUARES = [..."abcdefgh"].flatMap((f) => [..."12345678"].map((r) => f + r));

/** The centre of a square. */
export function spot(square: string, view: View): Pt {
  const f = square.charCodeAt(0) - 97, r = Number(square[1]) - 1;
  return view === "white" ? [f * 100 + 50, (7 - r) * 100 + 50] : [(7 - f) * 100 + 50, r * 100 + 50];
}
const toward = ([ax, ay]: Pt, [bx, by]: Pt, d: number): Pt => { const l = Math.hypot(bx - ax, by - ay) || 1; return [ax + ((bx - ax) / l) * d, ay + ((by - ay) / l) * d]; };

/** An arrow. It stops at the edge of a square that holds a piece, because that piece is what the player should see. */
function Rod({ points, kind, delay, thin, taken }: { points: Pt[]; kind: Mark; delay: number; thin?: boolean; taken: boolean }) {
  const goal = points.at(-1)!, prev = points.at(-2)!;
  const reach = Math.hypot(goal[0] - prev[0], goal[1] - prev[1]);
  const end = taken ? toward(goal, prev, Math.min(54, (46 * reach) / Math.max(Math.abs(goal[0] - prev[0]), Math.abs(goal[1] - prev[1])))) : goal;
  const start = toward(points[0], points[1], points.length === 2 && reach < 150 ? 8 : 26), stop = toward(end, prev, 34);
  const line = [start, ...points.slice(1, -1), stop];
  const d = `M${line.map((p) => p.map((n) => n.toFixed(1)).join(",")).join("L")}`;
  const angle = (Math.atan2(end[1] - prev[1], end[0] - prev[0]) * 180) / Math.PI;
  const w = thin ? 11 : 17;
  const time = DRAW * Math.max(1, (points.length - 1) * 0.8);
  const rod = { d, pathLength: 1, className: "rod", style: { animationDelay: `${delay}s`, animationDuration: `${time}s` } };
  const [light, deep] = COLOR[kind];
  return (
    <g>
      <path {...rod} stroke="#1a0800" strokeOpacity=".38" strokeWidth={w + 3} transform="translate(3 9)" />
      <path {...rod} stroke={deep} strokeWidth={w} />
      <path {...rod} stroke={light} strokeWidth={w * 0.62} transform="translate(-1 -2)" />
      <path {...rod} stroke="#fff" strokeOpacity=".7" strokeWidth={w * 0.16} transform="translate(-2 -5)" />
      <g transform={`translate(${end[0]} ${end[1]}) rotate(${angle})`}>
        <g className="tip" style={{ animationDelay: `${delay + time * 0.8}s` }}>
          <path d="M8,4 L-42,-29 Q-33,3 -44,33 Z" fill="#1a0800" fillOpacity=".3" />
          <path d="M4,0 L-42,-27 Q-33,0 -42,27 Z" fill={deep} />
          <path d="M-4,-1 L-36,-20 Q-29,-1 -36,16 Z" fill={light} />
        </g>
      </g>
    </g>
  );
}

/** The piece itself travels its route once, then waits on the last square. If a piece stands there, it fades so that both stay readable. */
function Traveller({ route, view, code, delay, taken }: { route: Route; view: View; code: string; delay: number; taken: boolean }) {
  const ref = useRef<HTMLImageElement>(null);
  const pts = route.stops.map((s) => spot(s, view));
  const at = ([x, y]: Pt) => `translate(${x - 50}%, ${y - 50}%)`;
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const run = ref.current?.animate([...pts.map((p) => ({ transform: at(p), opacity: 1, easing: "ease-in-out" })), ...(taken ? [{ transform: at(pts.at(-1)!), opacity: 0 }] : [])], { duration: 650 * (pts.length - (taken ? 0 : 1)), delay: delay * 1000, fill: "backwards" });
    return () => run?.cancel();
  }, []);
  return <img ref={ref} className="traveller" src={`/art/${code}.webp`} alt="" style={{ transform: at(pts.at(-1)!), opacity: taken ? 0 : undefined }} />;
}

export function BoardMarks({ view, story, small, arrows, squares, routes, focus, labels, pieceAt }: Required<Extras> & {
  view: View; story: boolean; small: boolean; arrows: Arrow[]; squares: Highlight[]; pieceAt: (square: string) => string | undefined;
}) {
  const id = useId().replace(/[^\w-]/g, "");
  if (!arrows.length && !squares.length && !routes.length && !focus.length && !labels.length) return null;
  const key = JSON.stringify([view, arrows, squares, routes, focus, labels]);
  const lit = focus.length ? focus : [...arrows.flatMap((a) => [a.from, a.to]), ...squares.map((s) => s.square), ...routes.flatMap((r) => r.stops)];
  const starts = arrows.map((_, i) => (small ? 0 : 0.15 + i * (DRAW + 0.1)));
  const afterArrows = small ? 0 : 0.15 + arrows.length * (DRAW + 0.1);
  const afterAll = afterArrows + routes.length * 1.2;
  // Labels would be too small to read on a small board.
  const pins = small ? [] : placePins(labels, (s) => spot(s, view), SQUARES.filter((s) => pieceAt(s)), [...arrows.map((a) => [a.from, a.to]), ...routes.map((r) => r.stops)].map((l) => l.map((s) => spot(s, view))), [...new Set(lit)]);
  return (
    <div className={small ? "marks still" : "marks"} key={key} aria-hidden="true">
      <svg viewBox="0 0 800 800">
        <defs>
          <filter id={`${id}-soft`}><feGaussianBlur stdDeviation="7" /></filter>
          <mask id={`${id}-lit`}><rect width="800" height="800" fill="#fff" /><g filter={`url(#${id}-soft)`}>{[...new Set(lit)].map((s) => { const [x, y] = spot(s, view); return <rect key={s} x={x - 50} y={y - 50} width="100" height="100" fill="#000" />; })}</g></mask>
        </defs>
        {(story || focus.length > 0) && lit.length > 0 && <rect className="dim" width="800" height="800" fill="#0a0503" fillOpacity={focus.length ? 0.5 : 0.1} mask={`url(#${id}-lit)`} />}
        {focus.map((s) => { const [x, y] = spot(s, view); return <rect key={s} className="glow" x={x - 48} y={y - 48} width="96" height="96" rx="6" fill="none" stroke="#ffdf9a" strokeOpacity=".85" strokeWidth="3" />; })}
        {story && squares.map((s, i) => {
          const [x, y] = spot(s.square, view), [light, deep] = COLOR[s.kind];
          const hit = arrows.findIndex((a) => a.to === s.square);
          const delay = small ? 0 : hit >= 0 ? starts[hit] + DRAW : 0.1 * i;
          return (
            <g key={s.square + s.kind} className={`ring ${s.kind}`} style={{ animationDelay: `${delay}s` }}>
              <rect x={x - 46} y={y - 46} width="92" height="92" rx="9" fill="none" stroke={deep} strokeWidth="8" />
              <rect x={x - 46} y={y - 46} width="92" height="92" rx="9" fill="none" stroke={light} strokeWidth="3.5" />
              {s.kind !== "idea" && <g transform={`translate(${Math.min(x + 40, 780)} ${Math.max(y - 40, 20)})`}>
                <circle cx="2" cy="5" r="21" fill="#1a0800" fillOpacity=".4" />
                <circle r="19" fill={deep} stroke="#fff3dc" strokeWidth="3" />
                <path d={s.kind === "good" ? "M-8,0 L-2,7 L9,-7" : "M0,-10 L0,2 M0,10 L0,10.1"} stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </g>}
            </g>
          );
        })}
        {routes.map((r, i) => (
          <g key={r.stops.join()}>
            <Rod thin kind={r.kind} delay={afterArrows + i * 1.2} points={r.stops.map((s) => spot(s, view))} taken />
            {r.stops.slice(1, -1).map((s) => { const [x, y] = spot(s, view); return <circle key={s} className="stop" cx={x} cy={y} r="15" fill={COLOR[r.kind][0]} stroke={COLOR[r.kind][1]} strokeWidth="6" style={{ animationDelay: `${afterArrows + i * 1.2 + 0.3}s` }} />; })}
          </g>
        ))}
        {arrows.map((a, i) => <Rod key={a.from + a.to + a.kind} kind={a.kind} delay={starts[i]} points={[spot(a.from, view), spot(a.to, view)]} taken={Boolean(pieceAt(a.to))} />)}
        {pins.map((p) => (
          <g key={p.square} className="tie" style={{ animationDelay: `${afterAll}s` }}>
            <path d={`M${p.from}L${p.to}`} stroke="#1a0800" strokeOpacity=".45" strokeWidth="9" strokeLinecap="round" />
            <path d={`M${p.from}L${p.to}`} stroke="#fff6df" strokeWidth="4.5" strokeLinecap="round" />
            <circle cx={p.to[0]} cy={p.to[1]} r="9" fill="#fff6df" stroke="#5a3a16" strokeWidth="3" />
          </g>
        ))}
      </svg>
      {routes.map((r, i) => { const code = pieceAt(r.stops[0]); return code && <Traveller key={r.stops.join()} taken={Boolean(pieceAt(r.stops.at(-1)!))} route={r} view={view} code={code} delay={afterArrows + i * 1.2} />; })}
      {pins.map((p) => <span key={p.square} className="pin" style={{ left: `${(p.x + p.w / 2) / 8}%`, top: `${p.y / 8}%`, animationDelay: `${afterAll}s` }}>{p.text}</span>)}
    </div>
  );
}
