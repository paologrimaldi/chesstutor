import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { getGame, getMoment } from "@/lib/store";
import { explain, TutorError } from "@/lib/tutor";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => answer(async () => {
  const { again } = await readBody(req, z.object({ again: z.boolean().default(false) }));
  const moment = await getMoment((await params).id);
  const game = moment && (await getGame(moment.gameId));
  if (!moment || !game) throw new TutorError("That moment does not exist any more. Reload the page.");
  return (!again && moment.explanation) || (await explain(moment, game));
});
