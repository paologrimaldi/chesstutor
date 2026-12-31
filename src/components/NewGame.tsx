"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { post } from "@/lib/client";
import { LEVELS } from "@/lib/levels";
import type { Coaching } from "@/lib/types";

const COACHING: [Coaching, string, string][] = [
  ["all", "Stop me at every costly move", "Best for learning. You can try again as often as you like."],
  ["big", "Stop me only at big mistakes", "Smaller slips are marked, and you can open them when you want."],
  ["end", "Do not stop me", "Play like a real game and see your mistakes at the end."],
];

export function NewGame({ player, level: suggested, known }: { player: string | null; level: number; known: boolean }) {
  const router = useRouter();
  const [side, setSide] = useState("white");
  const [level, setLevel] = useState(suggested);
  const [coaching, setCoaching] = useState<Coaching>("all");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id } = await post<{ id: string }>("/api/play", { player, name, side, level, coaching });
      router.push(`/play/${id}`);
      if (!player) router.refresh();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <form className="play-new" onSubmit={start}>
      {!player && <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="nickname" /></label>}
      <fieldset><legend>You play</legend>
        <div className="choices">{[["white", "White"], ["black", "Black"], ["random", "Either one"]].map(([v, label]) => (
          <label key={v}><input type="radio" name="side" checked={side === v} onChange={() => setSide(v)} />{label}</label>
        ))}</div>
      </fieldset>
      <fieldset><legend>Strength of the tutor</legend>
        <div className="choices">{LEVELS.map((v) => (
          <label key={v}><input type="radio" name="level" checked={level === v} onChange={() => setLevel(v)} />{v}</label>
        ))}</div>
        <p className="note" style={{ margin: ".5rem 0 0" }}>Roughly on the Lichess scale. Chess.com ratings are usually about 300 lower.{known && ` ${suggested} is closest to you.`}</p>
      </fieldset>
      <fieldset><legend>When you make a mistake</legend>
        <div className="choices tall">{COACHING.map(([v, label, what]) => (
          <label key={v}><input type="radio" name="coaching" checked={coaching === v} onChange={() => setCoaching(v)} /><strong>{label}</strong><span className="note">{what}</span></label>
        ))}</div>
      </fieldset>
      <button disabled={busy}>{busy ? "Setting up the board…" : "Start the game"}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
