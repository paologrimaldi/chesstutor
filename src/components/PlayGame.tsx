"use client";
import { Chess, type Square } from "chess.js";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { post } from "@/lib/client";
import { nudge } from "@/lib/nudges";
import type { Arrow, Highlight, MoveMark, PlayState } from "@/lib/types";
import { Board } from "./Board";
import { MomentPanel } from "./GameReview";

/** Long enough to see your own move land before the tutor answers. */
const PAUSE_MS = 600;
const MARKS: Record<MoveMark, string> = { best: "", good: "", slip: "?!", mistake: "?" };
const PROMOTE = [["q", "Queen"], ["r", "Rook"], ["b", "Bishop"], ["n", "Knight"]];

export function PlayGame({ start, canAsk }: { start: PlayState; canAsk: boolean }) {
  const url = `/api/play/${start.id}`;
  const [state, setState] = useState(start);
  /** The player's move, shown while the server judges it. */
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [promoting, setPromoting] = useState<{ from: string; to: string } | null>(null);
  const [hint, setHint] = useState<{ from: string; to: string; step: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  /** The move that was just taken back after a stop, and what the tutor said about it. */
  const [retrying, setRetrying] = useState<{ san: string; ply: number; hint: string } | null>(null);
  const [error, setError] = useState("");
  const list = useRef<HTMLOListElement>(null);

  const board = useMemo(() => {
    const b = new Chess();
    for (const s of state.sans) b.move(s);
    if (sent) b.move(sent);
    return b;
  }, [state.sans, sent]);
  const moves = board.history({ verbose: true });
  const last = moves.at(-1);
  const color = state.side === "white" ? "w" : "b";
  const mine = !busy && !state.paused && !state.result && board.turn() === color;
  const targets = picked && mine ? board.moves({ square: picked as Square, verbose: true }) : [];
  const lastMine = state.sans.findLastIndex((_, i) => (i % 2 === 0) === (color === "w"));
  const item = open ? state.items.find((i) => i.moment.id === open) : null;
  const stoppedAt = state.paused ? state.moments.at(-1) ?? null : null;
  const stopped = state.items.find((i) => i.moment.id === stoppedAt);

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [state.sans.length, open]);

  async function act(body: { action: string; ply?: number; san?: string }, pause = 0): Promise<boolean> {
    setBusy(true);
    setError("");
    setHint(null);
    setPicked(null);
    setLeaving(false);
    try {
      const [next] = await Promise.all([post<PlayState>(url, body), new Promise((r) => setTimeout(r, pause))]);
      setState(next);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setSent(null);
      setBusy(false);
    }
  }

  function move(from: string, to: string, promotion?: string): boolean {
    if (!mine) return false;
    const options = board.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);
    const found = options.length > 1 && !promotion ? null : options.find((m) => !promotion || m.promotion === promotion);
    if (!found) {
      if (options.length) setPromoting({ from, to });
      return false;
    }
    setPromoting(null);
    setSent(found.san);
    void act({ action: "move", ply: state.sans.length, san: found.san }, PAUSE_MS);
    return true;
  }
  function onSquare(square: string) {
    if (!mine) return;
    setPromoting(null);
    if (picked && targets.some((m) => m.to === square)) { move(picked, square); return; }
    setPicked(square !== picked && board.get(square as Square)?.color === color ? square : null);
  }
  async function tryAgain() {
    const back = stopped && { san: state.sans.at(-1)!, ply: state.sans.length - 1, hint: nudge(stopped.moment.facts) };
    if (await act({ action: "back" })) { setOpen(null); setRetrying(back ?? null); }
  }
  async function playOn() { setOpen(null); setRetrying(null); await act({ action: "keep" }, PAUSE_MS); }
  /** Opens a mistake with the newest talk and explanation about it. */
  async function look(id: string) {
    if (!state.result) {
      const fresh = await fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (fresh) setState(fresh);
    }
    setOpen(id);
    window.scrollTo(0, 0);
  }
  async function askHint() {
    setError("");
    if (hint) { setHint({ ...hint, step: 2 }); return; }
    try { setHint({ ...(await post<{ from: string; to: string }>(url, { action: "hint" })), step: 1 }); } catch (e) { setError((e as Error).message); }
  }

  if (item) {
    return (
      <>
        <div className="play-bar">
          {state.paused && item.moment.id === stoppedAt ? (
            <>
              <button disabled={busy} onClick={tryAgain}>Take it back and try again</button>
              <button className="quiet" disabled={busy} onClick={playOn}>Keep my move and play on</button>
            </>
          ) : <button onClick={() => setOpen(null)}>Back to the game</button>}
          {error && <span className="error" role="alert">{error}</span>}
        </div>
        <MomentPanel key={item.moment.id} {...item} side={state.side} canAsk={canAsk} seen={0} playerId={state.playerId} auto after={[item.moment.facts.played]} />
      </>
    );
  }

  const squares: Highlight[] = [];
  const arrows: Arrow[] = [];
  if (hint) {
    squares.push({ square: hint.from, kind: "good" });
    if (hint.step === 2) arrows.push({ from: hint.from, to: hint.to, kind: "good" });
  } else if (picked) squares.push({ square: picked, kind: "idea" });
  else if (last) for (const square of [last.from, last.to]) squares.push({ square, kind: state.paused ? "danger" : "idea" });

  const verdict = lastMine >= 0 ? state.marks[lastMine] : null;
  const says = (): { tone?: string; title: string; text?: string } => {
    if (state.result) {
      const won = state.result === (color === "w" ? "1-0" : "0-1");
      const title = state.result === "1/2-1/2" ? "The game is a draw" : board.isCheckmate() ? (won ? "Checkmate. You won." : "Checkmate. The tutor won.") : "You resigned";
      const n = state.items.length;
      return { tone: "over", title, text: n ? `${n === 1 ? "One move" : `${n} moves`} cost you in this game, counting the ones you took back. Go through them while the game is fresh.` : "None of your moves cost you much in this game." };
    }
    if (promoting) return { title: "What should the pawn become?" };
    if (busy) return { title: "The tutor is thinking" };
    if (stopped) return { tone: "stop", title: `Wait. ${state.sans.at(-1)} costs you.`, text: nudge(stopped.moment.facts) };
    if (hint) return { title: hint.step === 1 ? "Look at the marked piece" : "This is the strongest move", text: hint.step === 1 ? "Where could it do the most?" : "Before you play it, ask yourself what it does." };
    if (retrying && state.sans.length === retrying.ply) return { tone: "chance", title: `Find something better than ${retrying.san}`, text: `The tutor said: “${retrying.hint}”` };
    if (retrying && lastMine < state.sans.length - 1 && verdict) {
      if (verdict === "best") return { title: "That is the move", text: "Nothing in the position is stronger." };
      if (verdict === "good") return { title: "That works", text: "This time the move holds." };
    }
    if (state.chance) return { tone: "chance", title: "Look closely", text: "The tutor’s last move was a mistake. There is a chance for you here." };
    if (verdict === "slip" || verdict === "mistake") return { title: "Your move", text: `Your ${state.sans[lastMine]} cost you something. Open it in the list of moves to see why.` };
    if (!state.sans.length || (state.sans.length === 1 && color === "b")) return { title: "Your move", text: state.coaching === "end" ? "Good luck. We will look at your mistakes at the end." : "Drag a piece, or click it and then its square." };
    return { title: board.isCheck() ? "You are in check" : "Your move" };
  };
  const { tone, title, text } = says();

  return (
    <div className="split">
      <h1 className="game-title" hidden>Game against the tutor</h1>
      <div className="play-board">
        <p className="seat"><strong>Chess Tutor</strong><span className="note">Level {state.level}</span></p>
        <Board fen={board.fen()} view={state.side} squares={squares} arrows={arrows} dots={targets.map((m) => m.to)} onMove={mine ? move : undefined} onSquare={onSquare}
          label={`Your game. ${last ? `Last move ${last.san}.` : ""} You play ${state.side === "white" ? "White" : "Black"}.`} />
        <p className="seat"><strong>You</strong><span className="note">{state.side === "white" ? "White" : "Black"}</span></p>
      </div>
      <div className="play-side">
        <section className={`panel says ${tone ?? ""}`} aria-live="polite" style={{ margin: 0 }}>
          <h2>{title}</h2>
          {text && <p>{text}</p>}
          {state.result ? <div className="row">{state.sans.length > 0 && <Link className="btn" href={`/g/${state.id}`}>Review the game</Link>}<Link className="btn quiet" href={`/play?player=${state.playerId}`}>Play again</Link></div>
            : promoting ? <div className="row">{PROMOTE.map(([p, name]) => <button key={p} onClick={() => move(promoting.from, promoting.to, p)}>{name}</button>)}<button className="quiet" onClick={() => setPromoting(null)}>Cancel</button></div>
            : stopped && !busy ? <div className="row"><button onClick={tryAgain}>Try again</button><button className="quiet" onClick={() => look(stopped.moment.id)}>Show me why</button><button className="quiet" onClick={playOn}>Play on anyway</button></div>
            : null}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
        {!state.result && !state.paused && (
          <div className="row">
            <button className="quiet" disabled={!mine || hint?.step === 2} onClick={askHint}>{hint ? "Show the move" : "Hint"}</button>
            <button className="quiet" disabled={!mine || lastMine < 0} onClick={() => { setRetrying(null); void act({ action: "back" }); }}>Take back</button>
            {leaving ? <><button className="quiet" onClick={() => act({ action: "resign" })}>Yes, resign</button><button className="quiet" onClick={() => setLeaving(false)}>Keep playing</button></>
              : <button className="quiet" disabled={!mine} onClick={() => setLeaving(true)}>Resign</button>}
          </div>
        )}
        {moves.length > 0 && (
          <section className="panel" style={{ margin: 0 }} aria-label="Moves">
            <ol className="score" ref={list}>
              {Array.from({ length: Math.ceil(moves.length / 2) }, (_, n) => (
                <li key={n}>
                  <span className="note">{n + 1}.</span>
                  {[2 * n, 2 * n + 1].map((i) => {
                    const mark = state.marks[i], id = state.moments[i];
                    const paused = id === stoppedAt;
                    return id && !paused && i < state.sans.length
                      ? <button key={i} className={mark ?? ""} aria-label={`${moves[i].san}, a costly move. See why.`} onClick={() => look(id)}>{moves[i].san}{MARKS[mark!]}</button>
                      : <span key={i}>{moves[i]?.san ?? ""}</span>;
                  })}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}
