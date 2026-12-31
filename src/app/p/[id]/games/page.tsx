import Link from "next/link";
import { notFound } from "next/navigation";
import { GameList } from "@/components/GameList";
import { ScanStatus } from "@/components/ScanStatus";
import { isScanning } from "@/lib/scan";
import { getPlayer, listGames, scanCounts } from "@/lib/store";

export default async function Games({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getPlayer(id))) notFound();
  const [games, counts] = await Promise.all([listGames(id), scanCounts(id)]);
  return (
    <>
      <div className="head"><h1>Your games</h1><p className="note"><Link href="/accounts">Get new games</Link></p></div>
      <ScanStatus key={`${counts.total}-${isScanning(id)}`} player={id} initial={{ ...counts, running: isScanning(id) }} />
      {games.length ? <GameList games={games} /> : <p className="empty">No games yet. <Link href="/accounts">Connect Chess.com or Lichess, or add a file</Link>.</p>}
    </>
  );
}
