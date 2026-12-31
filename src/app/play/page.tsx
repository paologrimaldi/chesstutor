import Link from "next/link";
import { NewGame } from "@/components/NewGame";
import { currentPlayer } from "@/lib/current";
import { ratingOf } from "@/lib/game";
import { nearestLevel } from "@/lib/levels";
import { getPlayer, listLive } from "@/lib/store";
import "./play.css";

export const dynamic = "force-dynamic";

export default async function PlayPage({ searchParams }: { searchParams: Promise<{ player?: string }> }) {
  const asked = (await searchParams).player;
  const player = (asked && (await getPlayer(asked))) || (await currentPlayer());
  const rating = player && (await ratingOf(player));
  const open = player ? (await listLive()).filter((x) => x.game.playerId === player.id && x.live.sans.length > 1) : [];
  return (
    <>
      <h1>Play against the tutor</h1>
      <p className="lead">Play a normal game. When a move costs you, the tutor pauses the game, gives you a hint and lets you try again or see why.</p>
      {open.length > 0 && (
        <section className="panel" style={{ marginBottom: "2rem", maxWidth: "42rem" }}>
          <h2>Unfinished games</h2>
          <ul className="plain">{open.slice(0, 5).map(({ game, live }) => (
            <li key={game.id}><Link href={`/play/${game.id}`}>You as {game.side === "white" ? "White" : "Black"} against level {live.level}</Link> <span className="note">{Math.ceil(live.sans.length / 2)} moves, started {game.playedAt?.slice(0, 10)}</span></li>
          ))}</ul>
        </section>
      )}
      <NewGame player={player?.id ?? null} level={nearestLevel(rating ?? 1200)} known={rating !== null && rating !== undefined} />
    </>
  );
}
