"use client";
import { useState, type ReactNode } from "react";
import type { Frame, Side } from "@/lib/types";
import { Storyboard } from "./Storyboard";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export type Chapter = { key: string; label: string; view: Side; fen?: string; frames: Frame[]; text: ReactNode };

/** One board with several short stories to choose from. */
export function OpeningLesson({ chapters, label }: { chapters: Chapter[]; label: string }) {
  const [key, setKey] = useState(chapters[0].key);
  const c = chapters.find((x) => x.key === key) ?? chapters[0];
  return (
    <div>
      {chapters.length > 1 && (
        <nav className="moments" aria-label={label}>
          {chapters.map((x) => <button key={x.key} type="button" aria-pressed={x.key === c.key} onClick={() => setKey(x.key)}>{x.label}</button>)}
        </nav>
      )}
      <div className="split" key={c.key}>
        <Storyboard fen={c.fen ?? START} view={c.view} frames={c.frames} />
        <div className="panel">{c.text}</div>
      </div>
    </div>
  );
}
