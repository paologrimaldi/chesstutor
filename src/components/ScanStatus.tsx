"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { post } from "@/lib/client";

type State = { done: number; total: number; running: boolean };

export function ScanStatus({ player, initial }: { player: string; initial: State }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const left = s.total - s.done;
  useEffect(() => {
    if (!left || !s.running) return;
    const t = setInterval(async () => {
      const next = await fetch(`/api/players/${player}/scan`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!next) return;
      if (next.done !== s.done) router.refresh();
      setS(next);
    }, 2000);
    return () => clearInterval(t);
  }, [left, s, player, router]);
  if (!left) return null;
  return (
    <div className="scan" role="status">
      <p>{s.running ? `Reading your games: ${s.done} of ${s.total}. Patterns appear below as they are found.` : `${left} ${left === 1 ? "game is" : "games are"} still unread.`}</p>
      <progress value={s.done} max={s.total} />
      {!s.running && <button onClick={async () => { await post(`/api/players/${player}/scan`, {}).catch(() => {}); setS({ ...s, running: true }); }}>Continue reading</button>}
    </div>
  );
}
