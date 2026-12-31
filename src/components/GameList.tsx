import Link from "next/link";
import { pointsFor } from "@/lib/patterns";
import type { Game } from "@/lib/types";

type Listed = Game & { moments: number; failed: boolean };

export function GameList({ games }: { games: Listed[] }) {
  return (
    <ul className="games">{games.map((g) => {
      const p = pointsFor(g);
      const result = p === null ? "Unfinished" : p === 1 ? "Won" : p === 0 ? "Lost" : "Drawn";
      const row = (
        <>
          <span className={`result ${result}`}>{result}</span>
          <span>against {g.side === "white" ? g.black : g.white}
            <small>{[g.opening, g.speed, g.playedAt?.slice(0, 10)].filter(Boolean).join(", ")}</small></span>
          <span className="note">{g.graph ? `${g.moments || "No"} costly ${g.moments === 1 ? "mistake" : "mistakes"}` : g.failed ? "Could not be read" : "Not read yet"}</span>
        </>
      );
      return <li key={g.id}>{g.graph ? <Link href={`/g/${g.id}`}>{row}</Link> : <div>{row}</div>}</li>;
    })}</ul>
  );
}
