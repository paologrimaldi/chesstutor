"use client";
import { Chess } from "chess.js";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { ExplorerPosition } from "@/lib/explorer";
import { moveLabel } from "@/lib/position";
import type { EngineLine, Side } from "@/lib/types";
import { Board } from "./Board";

type Found = { name: string; eco: string; moves: string[] };
type Props = {
  start: string[]; band: number; bands: readonly string[]; counted: { source: string; games: number } | null;
  player: { id: string; name: string } | null; side: Side; lessons: { slug: string; name: string; line: string[] }[];
};
const get = async <T,>(url: string, signal: AbortSignal): Promise<T> => {
  const res = await fetch(url, { signal });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return body;
};
const share = (n: number, of: number) => Math.round((n / of) * 100);

export function Explorer(p: Props) {
  const [path, setPath] = useState(p.start);
  const [band, setBand] = useState(p.band);
  const [view, setView] = useState<Side>(p.side);
  const [at, setAt] = useState<ExplorerPosition | null>(null);
  const [lines, setLines] = useState<EngineLine[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [error, setError] = useState("");
  const board = useMemo(() => { const b = new Chess(); for (const m of path) b.move(m); return b; }, [path]);
  const fen = board.fen();
  const last = board.history({ verbose: true }).at(-1);
  const line = path.join(",");

  useEffect(() => {
    const stop = new AbortController();
    setError("");
    const own = p.player ? `&player=${p.player.id}&side=${view}` : "";
    get<ExplorerPosition>(`/api/openings/position?moves=${encodeURIComponent(line)}&band=${band}${own}`, stop.signal)
      .then(setAt).catch((e) => { if (!stop.signal.aborted) setError(e.message); });
    window.history.replaceState(null, "", line ? `/openings?moves=${encodeURIComponent(line)}&side=${view}` : `/openings?side=${view}`);
    return () => stop.abort();
  }, [line, band, view, p.player]);
  useEffect(() => {
    const stop = new AbortController();
    setLines(null);
    // Stockfish is asked once the player rests on a position, not for every one they pass.
    const t = setTimeout(() => get<{ lines: EngineLine[] }>(`/api/openings/engine?moves=${encodeURIComponent(line)}`, stop.signal).then((r) => setLines(r.lines)).catch(() => {}), 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [line]);
  useEffect(() => {
    if (query.trim().length < 2) { setFound(null); return; }
    const stop = new AbortController();
    const t = setTimeout(() => get<{ found: Found[] }>(`/api/openings/search?q=${encodeURIComponent(query)}`, stop.signal).then((r) => setFound(r.found)).catch(() => {}), 200);
    return () => { clearTimeout(t); stop.abort(); };
  }, [query]);

  const go = (moves: string[]) => { setPath(moves); setPicked(null); };
  function move(from: string, to: string): boolean {
    if (path.length >= 40) return false;
    const m = board.moves({ verbose: true }).find((x) => x.from === from && x.to === to);
    if (!m) return false;
    go([...path, m.san]);
    return true;
  }
  const hover = picked ? board.moves({ verbose: true }).find((m) => m.san === picked) : null;
  const best = lines?.[0];
  const mover = board.turn() === "w" ? "White" : "Black";
  const whiteChance = best ? (board.turn() === "w" ? best.win : 100 - best.win) : null;
  const lesson = p.lessons.filter((l) => l.line.every((m, i) => path[i] === m)).sort((a, b) => b.line.length - a.line.length)[0];
  const fresh = at?.fen === fen ? at : null;

  return (
    <div className="split explorer">
      <div className="storyboard">
        <Board fen={fen} view={view} onMove={move} label={`Position after ${path.join(" ") || "no moves"}`}
          arrows={hover ? [{ from: hover.from, to: hover.to, kind: "idea" }] : []}
          squares={last ? [{ square: last.from, kind: "idea" }, { square: last.to, kind: "idea" }] : []} />
        <div className="frame-buttons explorer-buttons">
          <button type="button" className="quiet" disabled={!path.length} onClick={() => go([])}>Start</button>
          <button type="button" className="quiet" disabled={!path.length} onClick={() => go(path.slice(0, -1))}>Back</button>
          <button type="button" className="quiet" onClick={() => setView(view === "white" ? "black" : "white")}>Turn the board</button>
        </div>
      </div>
      <div className="panel">
        <div className="finder">
          <label>Find an opening
            <input type="search" value={query} placeholder="For example Caro-Kann or B12" onChange={(e) => setQuery(e.target.value)} />
          </label>
          {found && (
            <ul className="found">
              {found.map((o) => <li key={o.name}><button type="button" className="link" onClick={() => { go(o.moves); setQuery(""); }}>{o.name}</button> <span className="note">{o.eco}</span></li>)}
              {!found.length && <li className="note">No opening has that name. Try fewer words.</li>}
            </ul>
          )}
        </div>
        <h2 className="opening-name">{fresh?.name ?? (path.length ? "No name yet" : "The first move")}</h2>
        {path.length > 0 && <p className="line">{path.map((san, i) => <button type="button" className="link" key={i} aria-current={i === path.length - 1 ? "step" : undefined} onClick={() => go(path.slice(0, i + 1))}>{i % 2 ? san : moveLabel(i, san)}</button>)}</p>}
        {lesson && <p><Link href={`/openings/${lesson.slug}`}>See the plans of the {lesson.name}</Link></p>}
        <div className="engine" aria-live="polite">
          {best && whiteChance !== null ? (
            <>
              <div className="balance" role="img" aria-label={`White ${Math.round(whiteChance)}%, Black ${100 - Math.round(whiteChance)}%`}><span style={{ width: `${whiteChance}%` }} /></div>
              <p className="note">Stockfish gives White {Math.round(whiteChance)}%. Best for {mover}: {lines!.map((l, i) => <span key={l.moves[0]}>{i ? ", " : ""}<button type="button" className="link" onClick={() => go([...path, l.moves[0]])}>{l.moves[0]}</button></span>)}.</p>
            </>
          ) : <p className="note">{lines ? "The game is over here." : "Stockfish is looking at this position."}</p>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {p.counted && (
          <label className="band">Players rated (Lichess)
            <select value={band} onChange={(e) => setBand(Number(e.target.value))}>{p.bands.map((b, i) => <option key={b} value={i}>{b}</option>)}</select>
          </label>
        )}
        {fresh && (fresh.moves.length ? (
          <ul className="next-moves">
            {fresh.moves.map((m) => (
              <li key={m.san}>
                <button type="button" onClick={() => go([...path, m.san])} onMouseEnter={() => setPicked(m.san)} onMouseLeave={() => setPicked(null)} onFocus={() => setPicked(m.san)} onBlur={() => setPicked(null)}>
                  <strong>{m.san}</strong>
                  <span className="what">{m.name && m.name !== fresh.name ? m.name : m.book ? "Book move" : m.games ? "Played, but not in the book" : "Your own move"}</span>
                  {m.tally ? (
                    <span className="tally">
                      <span>{share(m.games, fresh.total) || "<1"}% play this ({m.games.toLocaleString("en-US")})</span>
                      {m.games < 30 ? <span className="note">Too few games to judge</span> : <span className="wdl" role="img" aria-label={`White won ${share(m.tally[0], m.games)}%, drawn ${share(m.tally[1], m.games)}%, Black won ${share(m.tally[2], m.games)}%`}>
                        <i style={{ width: `${(m.tally[0] / m.games) * 100}%` }}>{share(m.tally[0], m.games)}%</i><i style={{ width: `${(m.tally[1] / m.games) * 100}%` }} /><i style={{ width: `${(m.tally[2] / m.games) * 100}%` }}>{share(m.tally[2], m.games)}%</i>
                      </span>}
                    </span>
                  ) : null}
                  {m.own && <span className="own">{p.player?.name}: {m.own.games} {m.own.games === 1 ? "game" : "games"}, {m.own.points} of {m.own.scored} points</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="empty">This position is outside the book. Go back a move, or try a move on the board to see what Stockfish thinks.</p>)}
        <p className="note">{p.counted ? `Counted from ${p.counted.games.toLocaleString("en-US")} public Lichess games. The number of games is in brackets. The bar shows wins for White, draws and wins for Black.` : "Names and book moves come from the Lichess opening list."}</p>
      </div>
    </div>
  );
}
