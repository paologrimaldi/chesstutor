import Link from "next/link";
import { notFound } from "next/navigation";
import { GameReview } from "@/components/GameReview";
import { ScanStatus } from "@/components/ScanStatus";
import { sansOf } from "@/lib/openings";
import { isScanning } from "@/lib/scan";
import { getChat, getGame, listMoments, scanCounts, themeCounts } from "@/lib/store";
import { hasKey } from "@/lib/tutor";

export const dynamic = "force-dynamic";

export default async function GamePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const { id } = await params;
  const game = await getGame(id);
  if (!game) notFound();
  const moments = await listMoments(id);
  const items = await Promise.all(moments.map(async (moment) => ({ moment, chat: (await getChat(moment.id)).entries })));
  const elo = (n: number | null) => (n ? ` (${n})` : "");
  return (
    <>
      <p className="note game-back"><Link href={`/p/${game.playerId}`}>Back to all patterns and games</Link></p>
      <h1 className="game-title">{game.white}{elo(game.whiteElo)} – {game.black}{elo(game.blackElo)}</h1>
      <p className="game-about">{[game.opening, game.speed, game.playedAt?.slice(0, 10), game.result].filter(Boolean).join(", ")}</p>
      {game.graph
        ? <GameReview items={items} graph={game.graph} side={game.side} gameId={id} playerId={game.playerId} canAsk={hasKey()} counts={await themeCounts(game.playerId)} start={(await searchParams).m ?? null} fixedSide={game.source === "tutor"} sans={sansOf(game.pgn)} />
        : <ScanStatus player={game.playerId} initial={{ ...(await scanCounts(game.playerId)), running: isScanning(game.playerId) }} />}
    </>
  );
}
