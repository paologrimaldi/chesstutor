import { bestLines } from "@/lib/engineCache";
import { readPath } from "@/lib/explorer";
import { answer } from "@/lib/http";
import { TutorError } from "@/lib/tutor";

export const GET = (req: Request) => answer(async () => {
  const at = readPath(new URL(req.url).searchParams.get("moves") ?? "");
  if (!at) throw new TutorError("That line has a move that is not legal, or is too long.");
  return { lines: await bestLines(at.fen) };
});
