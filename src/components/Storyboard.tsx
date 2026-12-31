"use client";
import { useCallback, useEffect, useState } from "react";
import { play } from "@/lib/position";
import type { Frame, Side } from "@/lib/types";
import { sceneOf } from "@/lib/storyboard";
import { Board } from "./Board";
import { shared, STEP_MS, useWalk } from "./useWalk";

/** Buttons and caption for a series of pictures. The board itself is drawn by whoever owns it. */
export function FrameControls({ frames, at, onGo }: { frames: Frame[]; at: number; onGo: (i: number) => void }) {
  const [playing, setPlaying] = useState(false);
  const last = frames.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (at >= last) { setPlaying(false); return; }
    const { path, caption } = frames[at];
    const newMoves = at ? path.length - shared(frames[at - 1].path, path) : 0;
    const t = setTimeout(() => onGo(at + 1), 1200 + caption.length * 45 + newMoves * STEP_MS);
    return () => clearTimeout(t);
  }, [playing, at, last, frames, onGo]);
  const go = (i: number) => { setPlaying(false); onGo(i); };
  return (
    <div className="frames">
      <p className="caption" aria-live="polite">{frames[Math.max(at, 0)].caption}</p>
      <div className="frame-buttons">
        <button type="button" className="quiet" disabled={at <= 0} onClick={() => go(at - 1)}>Back</button>
        <ol className="steps">
          {frames.map((f, i) => (
            <li key={i}><button type="button" aria-label={`Picture ${i + 1} of ${frames.length}`} aria-current={i === at ? "step" : undefined} onClick={() => go(i)} /></li>
          ))}
        </ol>
        {at < last ? <button type="button" onClick={() => go(at + 1)}>Next picture</button>
          : <button type="button" onClick={() => go(0)}>See it again</button>}
        <button type="button" className="quiet" onClick={() => { if (at >= last) onGo(0); setPlaying(!playing); }}>{playing ? "Pause" : "Play all"}</button>
      </div>
    </div>
  );
}

export function Storyboard({ fen, view, frames }: { fen: string; view: Side; frames: Frame[] }) {
  const [{ at, back }, setAt] = useState({ at: 0, back: false });
  const go = useCallback((i: number) => setAt((old) => ({ at: i, back: i < old.at })), []);
  const f = frames[at];
  const { path, walking } = useWalk(f.path, back);
  return (
    <div className="storyboard">
      <Board fen={play(fen, path)?.fen ?? fen} view={view} arrows={walking ? [] : f.arrows} squares={walking ? [] : f.squares} {...sceneOf(walking ? null : f)} label={f.caption} />
      <FrameControls frames={frames} at={at} onGo={go} />
    </div>
  );
}
