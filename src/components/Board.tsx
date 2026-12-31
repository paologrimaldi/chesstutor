"use client";
import { Chess } from "chess.js";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Chessboard, type PieceRenderObject } from "react-chessboard";
import type { Arrow, Extras, Highlight, Mark } from "@/lib/types";
import { BoardMarks, spot } from "./BoardMarks";

const WASH: Record<Mark, string> = { good: "rgba(24,176,120,.6)", danger: "rgba(224,52,32,.6)", idea: "rgba(255,190,40,.55)" };
const CODES = ["wP", "wR", "wN", "wB", "wQ", "wK", "bP", "bR", "bN", "bB", "bQ", "bK"];

/** Which piece stands on each square, such as { e1: "wK" }. */
function piecesOf(fen: string): Record<string, string> {
  const out: Record<string, string> = {};
  fen.split(" ")[0].split("/").forEach((row, r) => {
    let f = 0;
    for (const c of row) {
      if (/\d/.test(c)) f += Number(c);
      else out[`${"abcdefgh"[f++]}${8 - r}`] = (c === c.toUpperCase() ? "w" : "b") + c.toUpperCase();
    }
  });
  return out;
}

/** The king that is in check, and whether that is the end of the game. */
function kingIn(fen: string): { square: string; mate: boolean } | null {
  try {
    const b = new Chess(fen);
    return b.isCheck() ? { square: b.findPiece({ type: "k", color: b.turn() })[0], mate: b.isCheckmate() } : null;
  } catch { return null; }
}

export function Board(props: {
  fen: string; view: "white" | "black"; arrows?: Arrow[]; squares?: Highlight[]; label: string;
  /** A picture that explains something: the squares that matter are lit and the rest dims. */
  story?: boolean;
  small?: boolean; onMove?: (from: string, to: string) => boolean;
  /** Squares the chosen piece can go to, and what happens when a square is clicked. */
  dots?: string[]; onSquare?: (square: string) => void;
} & Extras) {
  const id = useId();
  const { fen, view, small } = props;
  const king = useMemo(() => kingIn(fen), [fen]);
  const pieces = useMemo<PieceRenderObject>(() => Object.fromEntries(CODES.map((code) => [code, (p) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={king?.mate && king.square === p?.square ? "man beaten" : "man"} src={`/art/${code}.webp`} alt="" draggable={false} />
  )])), [king]);

  // A captured piece topples instead of vanishing.
  const before = useRef(fen);
  const [fallen, setFallen] = useState<{ square: string; code: string; key: string } | null>(null);
  useEffect(() => {
    const [a, b] = [piecesOf(before.current), piecesOf(fen)];
    before.current = fen;
    const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((s) => a[s] !== b[s]);
    const taken = changed.length <= 3 ? changed.find((s) => a[s] && b[s] && a[s][0] !== b[s][0]) : null;
    setFallen(taken ? { square: taken, code: a[taken], key: fen } : null);
  }, [fen]);

  const files = view === "white" ? "abcdefgh" : "hgfedcba", ranks = view === "white" ? "87654321" : "12345678";
  return (
    <div className={small ? "board small" : "board"} role="img" aria-label={props.label}>
      {!small && <><span className="files" aria-hidden="true">{[...files].map((c) => <i key={c}>{c}</i>)}</span><span className="ranks" aria-hidden="true">{[...ranks].map((c) => <i key={c}>{c}</i>)}</span></>}
      <div className="field">
        <Chessboard
          options={{
            id, position: fen, boardOrientation: view, pieces,
            squareStyles: {
              ...(king && { [king.square]: { background: "radial-gradient(circle, rgba(235,40,20,.95) 20%, rgba(200,30,15,.5) 55%, transparent 78%)" } }),
              ...Object.fromEntries((props.squares ?? []).map((s) => [s.square, { background: WASH[s.kind] }])),
              ...Object.fromEntries((props.dots ?? []).map((s) => [s, { background: "radial-gradient(circle, rgba(20,12,6,.55) 17%, rgba(255,240,210,.35) 19%, transparent 22%)" }])),
            },
            onSquareClick: props.onSquare && (({ square }) => props.onSquare!(square)),
            boardStyle: { background: "none" }, lightSquareStyle: { background: "none" }, darkSquareStyle: { background: "none" },
            dropSquareStyle: { boxShadow: "inset 0 0 0 4px rgba(255,200,80,.9)" },
            showNotation: false, allowDrawingArrows: false, allowDragging: Boolean(props.onMove),
            animationDurationInMs: 350, showAnimations: !small,
            onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(targetSquare && props.onMove?.(sourceSquare, targetSquare)),
          }}
        />
        {fallen && !small && <img key={fallen.key} className="fallen" src={`/art/${fallen.code}.webp`} alt="" style={{ left: `${(spot(fallen.square, view)[0] - 50) / 8}%`, top: `${(spot(fallen.square, view)[1] - 50) / 8}%` }} />}
        <BoardMarks view={view} story={Boolean(props.story)} small={Boolean(small)} pieceAt={(s) => piecesOf(fen)[s]}
          arrows={props.arrows ?? []} squares={props.squares ?? []} routes={props.routes ?? []} focus={props.focus ?? []} labels={props.labels ?? []} />
      </div>
    </div>
  );
}
