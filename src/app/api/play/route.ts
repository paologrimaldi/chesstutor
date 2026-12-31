import { z } from "zod";
import { startGame } from "@/lib/game";
import { answer, readBody } from "@/lib/http";
import { MAX_LEVEL, MIN_LEVEL } from "@/lib/levels";
import { getPlayer, upsertPlayer } from "@/lib/store";
import { TutorError } from "@/lib/tutor";

const Body = z.object({
  player: z.string().max(40).nullable(), name: z.string().trim().max(40),
  side: z.enum(["white", "black", "random"]), level: z.number().int().min(MIN_LEVEL).max(MAX_LEVEL), coaching: z.enum(["all", "big", "end"]),
});

export const POST = (req: Request) => answer(async () => {
  const { player: id, name, side, level, coaching } = await readBody(req, Body);
  const player = id ? await getPlayer(id) : await upsertPlayer({ name: name || "You", chesscom: null, lichess: null });
  if (!player) throw new TutorError("That player does not exist any more. Reload the page.");
  return { id: await startGame(player, { side: side === "random" ? (Math.random() < 0.5 ? "white" : "black") : side, level, coaching }) };
});
