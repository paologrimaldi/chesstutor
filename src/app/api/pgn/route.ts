import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { fromPgn, ImportError } from "@/lib/importers";
import { startScan } from "@/lib/scan";
import { addGames, getPlayer, upsertPlayer } from "@/lib/store";

const Body = z.object({ pgn: z.string().max(5_000_000), name: z.string().trim().max(80), player: z.string().max(40).optional() });

export const POST = (req: Request) => answer(async () => {
  const body = await readBody(req, Body);
  if (!body.name) throw new ImportError("Enter your name as it appears in the file, so we know which side is yours.");
  const { games, unreadable } = fromPgn(body.pgn, body.name);
  const known = body.player ? await getPlayer(body.player) : null;
  const player = known ?? (await upsertPlayer({ name: body.name, chesscom: null, lichess: null }));
  const added = await addGames(player.id, games);
  startScan(player.id);
  return { player: player.id, added, unreadable };
});
