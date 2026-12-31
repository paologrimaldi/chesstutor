import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { portray } from "@/lib/tutor";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => answer(async () => {
  await readBody(req, z.object({}));
  return portray((await params).id);
});
