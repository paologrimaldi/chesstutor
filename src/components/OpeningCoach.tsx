"use client";
import Link from "next/link";
import { useState } from "react";
import { post } from "@/lib/client";
import type { ComparedGame, OpeningNote } from "@/lib/openingCoach";
import { moveLabel } from "@/lib/position";
import type { Side } from "@/lib/types";
import { OpeningLesson } from "./OpeningLesson";
import { Studying } from "./Studying";

const ENDED = (g: ComparedGame) => (g.points === null ? "" : g.points === 1 ? ", you won" : g.points === 0 ? ", you lost" : ", drawn");
/** Says which game a picture comes from, and where in it. */
const place = (n: OpeningNote, x: { gameId: string; path: string[] }) => `Game ${n.games.findIndex((g) => g.id === x.gameId) + 1}, after ${moveLabel(x.path.length - 1, x.path.at(-1)!)}`;
const placed = (n: OpeningNote) => n.pictures.map((x) => ({ ...x, caption: `${place(n, x)}. ${x.caption}` }));

export function OpeningCoach({ player, opening, side, initial, canAsk }: { player: string; opening: string; side: Side; initial: OpeningNote | null; canAsk: boolean }) {
  const [note, setNote] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function ask() {
    setBusy(true);
    setError("");
    try { setNote(await post<OpeningNote>(`/api/players/${player}/opening`, { opening })); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  const button = canAsk && (busy ? <Studying seconds={60} lines={["Laying your games side by side", "Finding where they turn", "Comparing with the plan of the opening", "Choosing the pictures"]} />
    : <button type="button" className={note ? "quiet" : ""} onClick={ask}>{note ? "Compare my games again" : "Compare my games in this opening"}</button>);
  return (
    <section>
      <h2>What the tutor sees in your games</h2>
      {note ? (
        <OpeningLesson label="Pictures from your games" chapters={[{
          key: note.diagnosis, label: "", view: side, frames: placed(note),
          text: <>
            <p className="lead">{note.diagnosis}</p>
            <h3>The plan</h3><p>{note.plan}</p>
            <h3>In your next game</h3><p>{note.change}</p>
            <p className="rule">{note.rule}</p>
            {note.unless && <p><strong>The exception.</strong> {note.unless.text} ({place(note, note.unless)}.)</p>}
            <h3>The games compared</h3>
            <ul className="compared">{note.games.map((g, i) => <li key={g.id}>Game {i + 1}: <Link href={`/g/${g.id}`}>against {g.opponent}</Link>{ENDED(g)}</li>)}</ul>
            {button}
          </>,
        }]} />
      ) : (
        <div className="coach">
          <p>{canAsk ? "The tutor can lay your games side by side and tell you which plan, piece or moment you keep missing." : "Add a Claude API key to .env.local and restart the app to have the tutor compare your games."}</p>
          {button}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
