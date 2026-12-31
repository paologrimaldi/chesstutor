"use client";
import { useEffect, useState } from "react";
import { play } from "@/lib/position";
import type { Frame, Side } from "@/lib/types";
import { Board } from "./Board";
import { STEP_MS, useWalk } from "./useWalk";

/** Buttons and caption for a series of pictures. The board itself is drawn by whoever owns it. */
export function FrameControls({ frames, at, onGo }: { frames: Frame[]; at: number; onGo: (i: number) => void }) {
  const [playing, setPlaying] = useState(false);
  const last = frames.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (at >= last) { setPlaying(false); return; }
    const t = setTimeout(() => onGo(at + 1), 1200 + frames[at].caption.length * 45 + frames[at].path.length * STEP_MS);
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
  const [at, setAt] = useState(0);
  const f = frames[at];
  const { path, walking } = useWalk(f.path);
  return (
    <div className="storyboard">
      <Board fen={play(fen, path)?.fen ?? fen} view={view} arrows={walking ? [] : f.arrows} squares={walking ? [] : f.squares} label={f.caption} />
      <FrameControls frames={frames} at={at} onGo={setAt} />
    </div>
  );
}
