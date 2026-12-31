import Link from "next/link";
import { Board } from "@/components/Board";
import { Explorer } from "@/components/Explorer";
import { lichessScale } from "@/lib/analyze";
import { BANDS, bandOf, statsSource } from "@/lib/book";
import { currentPlayer } from "@/lib/current";
import { readPath } from "@/lib/explorer";
import { GUIDES } from "@/lib/openingGuides";
import { play } from "@/lib/position";
import { latestRating } from "@/lib/store";
import "../openings.css";

export const dynamic = "force-dynamic";
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export default async function OpeningsPage({ searchParams }: { searchParams: Promise<{ moves?: string; side?: string }> }) {
  const { moves, side } = await searchParams;
  const player = await currentPlayer();
  const elo = player ? lichessScale(await latestRating(player.id, "lichess"), await latestRating(player.id, "chesscom")) : 1500;
  return (
    <>
      <div className="head">
        <h1>Opening database</h1>
        {player && <Link href={`/p/${player.id}/openings`}>Back to your openings</Link>}
      </div>
      <Explorer start={readPath(moves ?? "")?.path ?? []} band={bandOf(elo)} bands={BANDS} counted={statsSource()} side={side === "black" ? "black" : "white"}
        player={player && { id: player.id, name: player.name }} lessons={GUIDES.map(({ slug, name, line }) => ({ slug, name, line }))} />
      <section>
        <h2>Plans and traps, opening by opening</h2>
        <ul className="cards">{GUIDES.map((g) => (
          <li key={g.slug}><Link className="card" href={`/openings/${g.slug}`}>
            <Board small fen={play(START, g.line)!.fen} view="white" label={g.name} />
            <h3>{g.name}</h3><p>{g.idea}</p>
          </Link></li>
        ))}</ul>
      </section>
    </>
  );
}
