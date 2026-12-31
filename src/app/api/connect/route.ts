import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { fromChessCom, fromLichess, ImportError, type NewGame } from "@/lib/importers";
import { startScan } from "@/lib/scan";
import { addGames, attachAccount, retryFailed, setSpeeds, upsertPlayer } from "@/lib/store";
import type { Speed } from "@/lib/types";

const Body = z.object({ chesscom: z.string().max(40), lichess: z.string().max(40), speeds: z.array(z.enum(["bullet", "blitz", "rapid", "daily"])).max(4), player: z.string().max(40).optional() });

export const POST = (req: Request) => answer(async () => {
  const body = await readBody(req, Body);
  const chesscom = body.chesscom.trim() || null;
  const lichess = body.lichess.trim() || null;
  if (!chesscom && !lichess) throw new ImportError("Enter a Chess.com or a Lichess username.");
  const speeds: Speed[] = [...new Set(body.speeds)];
  if (!speeds.length) throw new ImportError("Choose at least one game speed.");
  // Fetch first: a mistyped username should not leave an empty player behind.
  const games: NewGame[] = [];
  if (chesscom) games.push(...(await fromChessCom(chesscom, speeds)));
  if (lichess) games.push(...(await fromLichess(lichess, speeds)));
  if (!games.length) throw new ImportError("No finished standard games at those speeds. Try choosing another speed.");
  const player = body.player ? await attachAccount(body.player, { chesscom, lichess }) : await upsertPlayer({ name: chesscom ?? lichess!, chesscom, lichess });
  if (!player) throw new ImportError("That username already belongs to another player here, or this player already has an account on that site.");
  await setSpeeds(player.id, speeds);
  const added = await addGames(player.id, games);
  await retryFailed(player.id);
  startScan(player.id);
  return { player: player.id, added };
});
