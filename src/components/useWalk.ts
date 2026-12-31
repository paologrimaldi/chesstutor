import { useEffect, useRef, useState } from "react";
import type { Path } from "@/lib/types";

export const STEP_MS = 650;
export const shared = (a: Path, b: Path) => { let n = 0; while (n < a.length && a[n] === b[n]) n++; return n; };

/** Follows a path on the board one move at a time, so the player sees how one picture leads to the next. Going back is instant. */
export function useWalk(target: Path, instant: boolean): { path: Path; walking: boolean } {
  const [shown, setShown] = useState(target);
  const latest = useRef(shown);
  latest.current = shown;
  const moving = useRef(false);
  const key = target.join(" ");
  useEffect(() => {
    let n = shared(latest.current, target);
    if (instant || target.length - n <= 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(target); return; }
    moving.current = true;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      setShown(target.slice(0, n));
      moving.current = n < target.length;
      if (n++ < target.length) timer = setTimeout(step, STEP_MS);
    };
    step();
    return () => { clearTimeout(timer); moving.current = false; };
    // The key stands for the path: a new array with the same moves is not a new target.
  }, [key]);
  // A single move is shown at once: it may be one the player just made.
  const left = target.length - shared(shown, target);
  const walking = !instant && (left > 1 || (left === 1 && moving.current));
  return { path: walking ? shown : target, walking };
}
