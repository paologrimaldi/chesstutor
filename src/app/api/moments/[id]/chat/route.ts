import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { getGame, getMoment } from "@/lib/store";
import { chat, TutorError } from "@/lib/tutor";

const Body = z.object({ question: z.string().trim().min(1).max(1500), path: z.array(z.string().max(10)).max(60) });
const g = globalThis as unknown as { __chatting?: Set<string> };
const busy = (g.__chatting ??= new Set());

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => answer(async () => {
  const { question, path } = await readBody(req, Body);
  const moment = await getMoment((await params).id);
  const game = moment && (await getGame(moment.gameId));
  if (!moment || !game) throw new TutorError("That moment does not exist any more. Reload the page.");
  if (busy.has(moment.id)) throw new TutorError("The tutor is still answering your last question.");
  busy.add(moment.id);
  try {
    return { entries: await chat(moment, game, question, path) };
  } finally {
    busy.delete(moment.id);
  }
});
