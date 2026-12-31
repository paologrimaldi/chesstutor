import Link from "next/link";
import { AccountRows } from "@/components/AccountRows";
import { ConnectForm } from "@/components/ConnectForm";
import { ScanStatus } from "@/components/ScanStatus";
import { UpdateGames } from "@/components/UpdateGames";
import { currentPlayer } from "@/lib/current";
import { isScanning } from "@/lib/scan";
import { gamesBySource, scanCounts } from "@/lib/store";

export default async function Accounts({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const player = (await searchParams).new ? null : await currentPlayer();
  if (!player) {
    return <><h1>Add a player</h1><p className="lead">Their games and patterns are kept apart from everyone else’s.</p><ConnectForm /></>;
  }
  const [counts, scan] = await Promise.all([gamesBySource(player.id), scanCounts(player.id)]);
  const running = isScanning(player.id);
  return (
    <>
      <h1>Accounts</h1>
      <p className="lead">Your games come from here. We only read public games, so no password is needed.</p>
      <ScanStatus key={`${scan.total}-${running}`} player={player.id} initial={{ ...scan, running }} />
      <AccountRows key={player.id} player={player} counts={counts} />
      {(player.chesscom || player.lichess) && <section className="panel"><h2>Which games to learn from</h2><UpdateGames key={player.id} player={player} /></section>}
      <p className="note">Is someone else using this computer? <Link href="/accounts?new=1">Add another player</Link></p>
    </>
  );
}
