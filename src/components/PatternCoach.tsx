"use client";
import { useState } from "react";
import { post } from "@/lib/client";
import type { PatternNote } from "@/lib/types";
import { Studying } from "./Studying";

export function PatternCoach({ player, theme, initial, canAsk }: { player: string; theme: string; initial: PatternNote | null; canAsk: boolean }) {
  const [note, setNote] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function ask() {
    setBusy(true);
    setError("");
    try { setNote(await post<PatternNote>(`/api/players/${player}/pattern`, { theme })); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  return (
    <section className="coach">
      <h2>What your examples have in common</h2>
      {note ? (
        <>
          <p>{note.insight}</p>
          {note.cause && <p><strong>Why it keeps happening.</strong> {note.cause}</p>}
          <p>{note.trigger}</p>
          <p className="rule">{note.habit}</p>
          <p>Ask yourself: “{note.question}”</p>
          {note.plan && <p><strong>Your next ten games.</strong> {note.plan}</p>}
          <p className="note">Based on your {note.basedOn} most costly examples.</p>
        </>
      ) : canAsk ? <p>The tutor can compare your examples and tell you what to watch for.</p>
        : <p>Add a Claude API key to .env.local and restart the app to have the tutor compare your examples.</p>}
      {canAsk && (busy ? <Studying seconds={30} lines={["Laying your examples side by side", "Looking for what they share", "Finding a habit that fixes it"]} /> : <button className={note ? "quiet" : ""} onClick={ask}>{note ? "Compare again" : "Compare my examples"}</button>)}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
