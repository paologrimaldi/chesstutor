"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { post } from "@/lib/client";
import { SpeedPicker } from "./SpeedPicker";

export function ConnectForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"account" | "file">("account");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { player } = mode === "account"
        ? await post<{ player: string }>("/api/connect", { chesscom: form.get("chesscom"), lichess: form.get("lichess"), speeds: form.getAll("speeds") })
        : await post<{ player: string }>("/api/pgn", { name: form.get("name"), pgn: await (form.get("file") as File).text() });
      router.push(`/p/${player}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="connect" onSubmit={submit}>
      <div className="switch" role="group" aria-label="Where are your games?">
        <button type="button" aria-pressed={mode === "account"} onClick={() => setMode("account")}>Online account</button>
        <button type="button" aria-pressed={mode === "file"} onClick={() => setMode("file")}>PGN file</button>
      </div>
      {mode === "account" ? (
        <div className="fields" key="account">
          <label>Chess.com username<input name="chesscom" autoComplete="off" spellCheck={false} /></label>
          <label>Lichess username<input name="lichess" autoComplete="off" spellCheck={false} /></label>
          <SpeedPicker />
        </div>
      ) : (
        <div className="fields" key="file">
          <label>Your name in the file<input name="name" required autoComplete="off" /></label>
          <label>PGN file<input name="file" type="file" accept=".pgn,.txt" required /></label>
        </div>
      )}
      <button disabled={busy}>{busy ? "Fetching games…" : "Find my patterns"}</button>
      <p className="note">{mode === "account" ? "One is enough. We read your 30 latest public games from each site. No password needed." : "The file can hold many games."}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
