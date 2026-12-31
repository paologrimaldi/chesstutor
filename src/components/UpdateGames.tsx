"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { post } from "@/lib/client";
import type { Player } from "@/lib/types";
import { SpeedPicker } from "./SpeedPicker";

/** Changes which speeds count and fetches the latest games. */
export function UpdateGames({ player }: { player: Player }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const speeds = new FormData(e.currentTarget).getAll("speeds");
    setBusy(true);
    setMessage(null);
    try {
      const { added } = await post<{ added: number }>("/api/connect", { chesscom: player.chesscom ?? "", lichess: player.lichess ?? "", speeds });
      setMessage({ text: added ? `Added ${added} ${added === 1 ? "game" : "games"}.` : "No new games.", bad: false });
      router.refresh();
    } catch (e) { setMessage({ text: (e as Error).message, bad: true }); }
    setBusy(false);
  }
  return (
    <form className="update" onSubmit={submit}>
      <SpeedPicker chosen={player.speeds} />
      <button className="quiet" disabled={busy}>{busy ? "Fetching games…" : "Update my games"}</button>
      {message && <p className={message.bad ? "error" : "note"} role="status">{message.text}</p>}
    </form>
  );
}
