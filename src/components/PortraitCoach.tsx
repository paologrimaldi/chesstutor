"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post } from "@/lib/client";
import type { Portrait } from "@/lib/types";

/** The coach's report on a player, with the counted facts it is built on. */
export function PortraitCoach({ player, initial, facts, canAsk, moments }: { player: string; initial: Portrait | null; facts: string[]; canAsk: boolean; moments: Record<string, { game: string; label: string }> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const r = initial;
  async function ask() {
    setBusy(true);
    setError("");
    try { await post(`/api/players/${player}/portrait`, {}); router.refresh(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  return (
    <section className="panel portrait">
      <h2>Your coach’s report</h2>
      {r && (
        <>
          <p className="lead">{r.style}</p>
          <h3>What to keep</h3><p>{r.strength}</p>
          <h3>What holds you back</h3><p>{r.weakness}</p>
          <h3>Work on these, in this order</h3>
          <ol>{r.priorities.map((p) => (
            <li key={p.title}>
              <strong>{p.title}</strong>
              <p>{p.why}</p><p>{p.how}</p>
              {moments[p.moment] && <Link href={`/g/${moments[p.moment].game}?m=${encodeURIComponent(p.moment)}`}>See it in your game: {moments[p.moment].label}</Link>}
            </li>
          ))}</ol>
          <p className="note">Based on {r.games} games.</p>
        </>
      )}
      {!r && canAsk && <p>The tutor can read all your games together and tell you how you play, what holds you back, and what to work on.</p>}
      {canAsk && <button className={r ? "quiet" : ""} disabled={busy} onClick={ask}>{busy ? "Reading your games…" : r ? "Write a new report" : "Write my report"}</button>}
      {error && <p className="error" role="alert">{error}</p>}
      <details open={!r}><summary>How you play, in numbers</summary><ul className="plain">{facts.map((f) => <li key={f}>{f}</li>)}</ul></details>
    </section>
  );
}
