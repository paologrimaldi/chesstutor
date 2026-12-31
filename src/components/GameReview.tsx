"use client";
import { Chess } from "chess.js";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { post } from "@/lib/client";
import { moveLabel, play } from "@/lib/position";
import { autoFrames, momentName } from "@/lib/storyboard";
import { INSIGHTS, themeName, type Arrow, type ChatEntry, type Explanation, type Extras, type Highlight, type Moment, type Path, type Side } from "@/lib/types";
import { marksOf } from "@/lib/marks";
import { Board } from "./Board";
import { Chances } from "./Chances";
import { FrameControls } from "./Storyboard";
import { Studying } from "./Studying";
import { useWalk } from "./useWalk";

type Item = { moment: Moment; chat: ChatEntry[] };
type View = { path: Path; arrows: Arrow[]; squares: Highlight[] } & Extras;

export function GameReview(props: { items: Item[]; graph: number[]; side: Side; gameId: string; playerId: string; canAsk: boolean; counts: Record<string, number>; start: string | null; fixedSide?: boolean; sans: string[] }) {
  const [current, setCurrent] = useState(Math.max(0, props.items.findIndex((i) => i.moment.id === props.start)));
  const item = props.items[current];
  const row = useRef<HTMLElement>(null);
  // Keep the chosen moment in view without moving the page.
  useEffect(() => {
    const chosen = row.current?.children[current] as HTMLElement | undefined;
    if (chosen) row.current!.scrollTo({ left: chosen.offsetLeft - 56 });
  }, [current]);
  return (
    <>
      {item ? (
        <>
          <nav ref={row} className="moments" aria-label="Moments that mattered">
            {props.items.map((i, n) => (
              <button key={i.moment.id} aria-pressed={n === current} onClick={() => setCurrent(n)}>
                <strong>{moveLabel(i.moment.facts.ply, i.moment.facts.played)}</strong> {momentName(i.moment.facts)}
              </button>
            ))}
          </nav>
          <MomentPanel key={item.moment.id} after={props.sans.slice(item.moment.facts.ply)} {...item} side={props.side} canAsk={props.canAsk} seen={props.counts[item.moment.facts.theme] ?? 0} playerId={props.playerId} />
        </>
      ) : <p className="empty">No costly mistakes in this game. Every move you made kept your chances within a few percent of the best one.</p>}
      <Graph graph={props.graph} plies={props.items.map((i) => i.moment.facts.ply)} current={current} onPick={setCurrent} />
      {!props.fixedSide && <SideSwitch gameId={props.gameId} side={props.side} />}
    </>
  );
}

function Graph({ graph, plies, current, onPick }: { graph: number[]; plies: number[]; current: number; onPick: (n: number) => void }) {
  const W = 1000, H = 120;
  const x = (i: number) => (graph.length < 2 ? 0 : (i / (graph.length - 1)) * W);
  const y = (v: number) => H - (v / 100) * H;
  const line = graph.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <figure className="graph">
      <figcaption>Your chances through the game. Dots mark the moments that mattered.</figcaption>
      <div className="graph-area">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`0,${H} ${line} ${W},${H}`} className="area" />
          <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="half" />
          <polyline points={line} className="line" />
        </svg>
        {/* A move that was taken back can lie past the end of the game. */}
        {plies.map((ply, n) => ply < graph.length && (
          <button key={n} className="dot" aria-label={`Go to moment ${n + 1}`} aria-pressed={n === current} onClick={() => onPick(n)}
            style={{ left: `${(x(ply) / W) * 100}%`, top: `${100 - graph[ply]}%` }} />
        ))}
      </div>
    </figure>
  );
}

const STUDY = ["Reading the pawn structure", "Asking what your opponent wants", "Following both plans", "Choosing what matters most", "Drawing the pictures"];
/** The piece that stands for each kind of insight. */
const TOKEN: Record<keyof typeof INSIGHTS, string> = { structure: "wP", plan: "wR", opponent: "bQ", piece: "wB", decision: "wK", habit: "wN" };

/** One mistake: its pictures, the tutor's explanation and the talk about it. */
export function MomentPanel({ moment, chat, side, canAsk, seen, playerId, auto, after }: Item & { after: string[]; side: Side; canAsk: boolean; seen: number; playerId: string; auto?: boolean }) {
  const { facts } = moment;
  const [explanation, setExplanation] = useState<Explanation | null>(moment.explanation);
  const [revealed, setRevealed] = useState(Boolean(auto));
  const [entries, setEntries] = useState(chat);
  const [busy, setBusy] = useState<"explain" | "chat" | null>(null);
  const [asked, setAsked] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const hinting = explanation?.mode === "hint_first" && !revealed;
  const frames = explanation?.frames ?? autoFrames(facts);
  const startView: View = { path: [], arrows: [], squares: [] };
  const [{ frame, back }, setFrame] = useState({ frame: 0, back: false });
  /** Set while the board shows something other than the picture story. */
  const [free, setFree] = useState<{ view: View; own: boolean; insight?: number } | null>(null);
  const view = free?.view ?? (hinting ? startView : frames[frame]);
  const { path, walking } = useWalk(view.path, back && !free);
  const fen = play(facts.fenBefore, path)?.fen ?? facts.fenBefore;
  // The gauge follows the picture: full before the mistake, falling as soon as it is on the board.
  const first = path[0];
  const chances = !first ? facts.winBefore : first === facts.played ? facts.winAfter : facts.better.find((l) => l.moves[0] === first)?.win ?? null;
  const real = view.path.every((m, i) => after[i] === m);
  const when = !view.path.length ? "Before your move" : real ? "Your game" : free?.own ? "Your idea" : "What could have happened";
  const stage = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  // Start at the last question, so a long answer is read from its beginning.
  useEffect(() => {
    const last = [...(log.current?.querySelectorAll<HTMLElement>(".say.player") ?? [])].at(-1);
    if (last) log.current!.scrollTo({ top: last.offsetTop });
  }, [entries, busy, hinting]);
  const go = useCallback((i: number) => { setFree(null); setFrame((old) => ({ frame: i, back: i < old.frame })); }, []);

  function onMove(from: string, to: string): boolean {
    if (walking) return false;
    // A move for the player also counts as "what I would have played instead", tried from the position before the mistake.
    for (const [base, path] of [[fen, view.path], [facts.fenBefore, []]] as [string, Path][]) {
      try {
        const move = new Chess(base).move({ from, to, promotion: "q" });
        setFree({ own: true, view: { path: [...path, move.san], arrows: [], squares: [{ square: from, kind: "idea" }, { square: to, kind: "idea" }] } });
        return true;
      } catch { /* not legal here */ }
    }
    return false;
  }
  async function explain(again = false) {
    setBusy("explain");
    setError("");
    try { setExplanation(await post<Explanation>(`/api/moments/${moment.id}/explain`, { again })); go(0); } catch (e) { setError((e as Error).message); }
    setBusy(null);
  }
  // During a game, asking "why" is already asking for the explanation, so nothing is held back as a hint.
  const begun = useRef(false);
  useEffect(() => { if (auto && canAsk && !explanation && !begun.current) { begun.current = true; void explain(); } }, []);
  async function send(e: FormEvent) {
    e.preventDefault();
    const question = text.trim();
    if (!question || busy) return;
    setBusy("chat");
    setAsked(question);
    setText("");
    setError("");
    try {
      const { entries: added } = await post<{ entries: ChatEntry[] }>(`/api/moments/${moment.id}/chat`, { question, path: view.path });
      setEntries((old) => [...old, ...added]);
      setRevealed(true);
      const board = added.at(-1)?.board;
      if (board) setFree({ own: false, view: board });
    } catch (e) {
      setError((e as Error).message);
      setText(question);
    }
    setBusy(null);
    setAsked("");
  }

  return (
    <div className="moment">
      <div className="moment-board" ref={stage}>
        <Chances value={chances} />
        <Board story={!free?.own} fen={fen} view={side} {...(walking ? {} : marksOf(view))} label="The position being explained. Drag a piece to try a move." onMove={onMove} />
        <p className={real ? "when" : "when could"}>{when}</p>
        {free ? (
          <div className="frames">
            <p className="caption">{free.own ? "Your own idea. Ask the tutor about it, or keep moving." : free.insight !== undefined ? explanation?.insights?.[free.insight]?.title : "The position the tutor is talking about."}</p>
            {free.insight !== undefined && <p className="below">{explanation?.insights?.[free.insight]?.text}</p>}
            <div className="frame-buttons">
              {free.own && <button className="quiet" onClick={() => setFree({ own: true, view: { path: view.path.slice(0, -1), arrows: [], squares: [] } })} disabled={!view.path.length}>Undo move</button>}
              <button onClick={() => setFree(null)}>Back to the pictures</button>
            </div>
          </div>
        ) : hinting ? <p className="caption">{explanation!.hint}</p> : <FrameControls frames={frames} at={frame} onGo={go} />}
      </div>

      <div className="moment-text">
        <p className="kind">{facts.theme === "other" ? momentName(facts) : <a href={`/p/${playerId}/${facts.theme}`}>{themeName(facts.theme)}</a>}{facts.theme !== "other" && seen >= 3 && <span className="seen"> {seen} times in your games</span>}</p>
        {!explanation ? (
          <>
            <h2>You played {facts.played}</h2>
            <p>The pictures show the engine’s best line. {canAsk ? "The tutor can explain why it works." : "Add a Claude API key to .env.local and restart the app to have the tutor explain why it works."}</p>
            {canAsk && (busy === "explain" ? <Studying seconds={50} lines={STUDY} /> : <button disabled={busy !== null} onClick={() => explain()}>Explain this moment</button>)}
          </>
        ) : hinting ? (
          <>
            <h2>What would you play instead of {facts.played}?</h2>
            <p>Try a move on the board, tell the tutor what you see, or look at the answer.</p>
            <button onClick={() => { setRevealed(true); go(0); }}>Show me</button>
          </>
        ) : (
          <>
            <h2>{explanation.idea}</h2>
            {explanation.insights?.length ? (
              <div className="insights">{explanation.insights.map((n, i) => (
                <button key={i} type="button" className="insight" aria-pressed={free?.insight === i} onClick={() => {
                  setFree({ own: false, insight: i, view: n.frame });
                  // On a phone the board is above the text: bring it back into sight.
                  if (stage.current && stage.current.getBoundingClientRect().top < -40) stage.current.scrollIntoView({ behavior: "smooth", block: "start" });
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/art/${TOKEN[n.about]}.webp`} alt="" /><small>{INSIGHTS[n.about]}</small><strong>{n.title}</strong><span>{n.text}</span>
                </button>
              ))}</div>
            ) : canAsk && (busy === "explain" ? <Studying seconds={50} lines={STUDY} /> : <p><button type="button" className="quiet" disabled={busy !== null} onClick={() => explain(true)}>Go deeper: structure and plans</button></p>)}
            <p className="rule">{explanation.rule}</p>
            {explanation.question && <p>{explanation.question}</p>}
          </>
        )}
        {canAsk && (
          <section className="chat" aria-label="Talk about this move">
            <div className="log" ref={log}>
              {hinting && entries.length > 0 && <p className="note">Your earlier talk about this move is hidden until you look at the answer.</p>}
              {!hinting && entries.map((e, i) => (
                <div key={i} className={`say ${e.role}`}>
                  <p>{e.text}</p>
                  {e.role === "tutor" && e.board && <button className="quiet" onClick={() => setFree({ own: false, view: e.board! })}>Show on the board</button>}
                </div>
              ))}
              {busy === "chat" && <><div className="say player"><p>{asked}</p></div><p className="note" role="status">Checking it on the board…</p></>}
            </div>
            <form onSubmit={send}>
              <label>Talk about this move
                <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Why can’t I just take the pawn?"
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
              </label>
              <button disabled={busy !== null || !text.trim()}>Ask</button>
            </form>
          </section>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>
  );
}

function SideSwitch({ gameId, side }: { gameId: string; side: Side }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const other = side === "white" ? "black" : "white";
  return (
    <p className="note whose">
      Reviewed from {side === "white" ? "White" : "Black"}’s side.{" "}
      <button className="link" disabled={state === "busy"} onClick={async () => {
        setState("busy");
        try { await post(`/api/games/${gameId}/side`, { side: other }); router.refresh(); } catch { setState("error"); }
      }}>I played {other === "white" ? "White" : "Black"}</button>
      {state === "error" && " That did not work. Try again."}
    </p>
  );
}
