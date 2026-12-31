import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { fromChessCom, fromLichess, ImportError, type NewGame } from "@/lib/importers";
import { startScan } from "@/lib/scan";
import { addGames, retryFailed, upsertPlayer } from "@/lib/store";

const Body = z.object({ chesscom: z.string().max(40), lichess: z.string().max(40) });

export const POST = (req: Request) => answer(async () => {
  const body = await readBody(req, Body);
  const chesscom = body.chesscom.trim() || null;
  const lichess = body.lichess.trim() || null;
  if (!chesscom && !lichess) throw new ImportError("Enter a Chess.com or a Lichess username.");
  // Fetch first: a mistyped username should not leave an empty player behind.
  const games: NewGame[] = [];
  if (chesscom) games.push(...(await fromChessCom(chesscom)));
  if (lichess) games.push(...(await fromLichess(lichess)));
  if (!games.length) throw new ImportError("That account has no finished standard games yet.");
  const player = await upsertPlayer({ name: chesscom ?? lichess!, chesscom, lichess });
  const added = await addGames(player.id, games);
  await retryFailed(player.id);
  startScan(player.id);
  return { player: player.id, added };
});
