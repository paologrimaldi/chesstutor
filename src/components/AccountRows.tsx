"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { post } from "@/lib/client";
import type { Player } from "@/lib/types";

type Row = "chesscom" | "lichess" | "pgn";
const games = (n: number) => `${n} ${n === 1 ? "game" : "games"}`;

/** Where a player's games come from: two sites and files. */
export function AccountRows({ player, counts }: { player: Player; counts: Record<string, number> }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Row | null>(null);
  const [message, setMessage] = useState<{ row: Row; text: string; bad: boolean } | null>(null);

  async function run(row: Row, work: () => Promise<{ added: number }>) {
    setBusy(row);
    setMessage(null);
    try {
      const { added } = await work();
      setMessage({ row, text: added ? `Added ${games(added)}.` : "No new games.", bad: false });
      router.refresh();
    } catch (e) { setMessage({ row, text: (e as Error).message, bad: true }); }
    setBusy(null);
  }
  const connect = (row: "chesscom" | "lichess") => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name"));
    void run(row, () => post("/api/connect", { chesscom: "", lichess: "", [row]: name, speeds: player.speeds, player: player.id }));
  };
  const upload = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run("pgn", async () => post("/api/pgn", { name: form.get("name"), pgn: await (form.get("file") as File).text(), player: player.id }));
  };
  const says = (row: Row) => message?.row === row && <p className={message.bad ? "error" : "note"} role="status">{message.text}</p>;
  return (
    <ul className="accounts">
      {([["chesscom", "Chess.com"], ["lichess", "Lichess"]] as const).map(([row, site]) => (
        <li key={row}>
          <h2>{site}</h2>
          {player[row] ? <p><strong className="on">Connected</strong> as {player[row]}, {games(counts[row] ?? 0)} read so far.</p> : (
            <form onSubmit={connect(row)}>
              <label>Your {site} username<input name="name" required autoComplete="off" spellCheck={false} /></label>
              <button disabled={busy !== null}>{busy === row ? "Fetching games…" : `Connect ${site}`}</button>
            </form>
          )}
          {says(row)}
        </li>
      ))}
      <li className="file">
        <h2>PGN file</h2>
        <p>For games from a club, a tournament or another app.{counts.pgn ? ` ${games(counts.pgn)} added so far.` : ""}</p>
        <form onSubmit={upload}>
          <label>Your name in the file<input name="name" required autoComplete="off" /></label>
          <label>File<input name="file" type="file" accept=".pgn,.txt" required /></label>
          <button className="quiet" disabled={busy !== null}>{busy === "pgn" ? "Reading the file…" : "Add games"}</button>
        </form>
        {says("pgn")}
      </li>
    </ul>
  );
}
