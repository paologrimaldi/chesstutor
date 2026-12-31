import { z } from "zod";
import { ImportError } from "./importers";
import { TutorError } from "./tutor";

class BadRequest extends Error {}

/** Reads a JSON body and refuses requests sent by other websites open in the same browser. */
export async function readBody<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) throw new BadRequest("Request refused.");
  if (!req.headers.get("content-type")?.includes("application/json")) throw new BadRequest("Request refused.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new BadRequest("Something is missing from that request. Reload the page and try again.");
  return parsed.data;
}

export async function answer(work: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await work());
  } catch (e) {
    if (e instanceof BadRequest || e instanceof ImportError || e instanceof TutorError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
