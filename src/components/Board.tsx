"use client";
import { useId } from "react";
import { Chessboard } from "react-chessboard";
import type { Arrow, Highlight, Mark } from "@/lib/types";

const COLOR: Record<Mark, string> = { good: "#0a7d55", danger: "#d3362a", idea: "#e8a400" };
const WASH: Record<Mark, string> = { good: "rgba(11,122,92,.55)", danger: "rgba(209,67,47,.6)", idea: "rgba(240,180,20,.65)" };

export function Board(props: {
  fen: string; view: "white" | "black"; arrows?: Arrow[]; squares?: Highlight[]; label: string;
  small?: boolean; onMove?: (from: string, to: string) => boolean;
}) {
  const id = useId();
  return (
    <div className="board" role="img" aria-label={props.label}>
      <Chessboard
        options={{
          id, position: props.fen, boardOrientation: props.view,
          arrows: (props.arrows ?? []).map((a) => ({ startSquare: a.from, endSquare: a.to, color: COLOR[a.kind] })),
          squareStyles: Object.fromEntries((props.squares ?? []).map((s) => [s.square, { background: WASH[s.kind] }])),
          lightSquareStyle: { backgroundColor: "#edf3f8" }, darkSquareStyle: { backgroundColor: "#84a7c9" },
          lightSquareNotationStyle: { color: "#3c5877" }, darkSquareNotationStyle: { color: "#14263d" },
          showNotation: !props.small, allowDrawingArrows: false, allowDragging: Boolean(props.onMove),
          animationDurationInMs: 350, showAnimations: !props.small,
          onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(targetSquare && props.onMove?.(sourceSquare, targetSquare)),
        }}
      />
    </div>
  );
}
