import { z } from "zod";
import { hintFor, keepMove, playMove, resign, stateOf, takeBack } from "@/lib/game";
import { answer, readBody } from "@/lib/http";
import { TutorError } from "@/lib/tutor";

type Ctx = { params: Promise<{ id: string }> };
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), ply: z.number().int().min(0), san: z.string().max(10) }),
  z.object({ action: z.enum(["back", "keep", "resign", "hint"]) }),
]);

export const GET = (_: Request, { params }: Ctx) => answer(async () => {
  const state = await stateOf((await params).id);
  if (!state) throw new TutorError("This game is over. Start a new one.");
  return state;
});
export const POST = (req: Request, { params }: Ctx) => answer(async () => {
  const body = await readBody(req, Body);
  const { id } = await params;
  switch (body.action) {
    case "move": return playMove(id, body.ply, body.san);
    case "back": return takeBack(id);
    case "keep": return keepMove(id);
    case "resign": return resign(id);
    case "hint": return hintFor(id);
  }
});
