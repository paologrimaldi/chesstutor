import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { startScan } from "@/lib/scan";
import { getGame, setSide } from "@/lib/store";
import { TutorError } from "@/lib/tutor";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => answer(async () => {
  const { side } = await readBody(req, z.object({ side: z.enum(["white", "black"]) }));
  const game = await getGame((await params).id);
  if (!game) throw new TutorError("That game does not exist any more.");
  await setSide(game.id, side);
  startScan(game.playerId);
  return { ok: true };
});
