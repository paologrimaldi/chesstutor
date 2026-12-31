import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { isScanning, startScan } from "@/lib/scan";
import { retryFailed, scanCounts } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_: Request, { params }: Ctx) => answer(async () => {
  const { id } = await params;
  return { ...(await scanCounts(id)), running: isScanning(id) };
});
export const POST = (req: Request, { params }: Ctx) => answer(async () => {
  await readBody(req, z.object({}));
  const { id } = await params;
  if (!isScanning(id)) await retryFailed(id);
  startScan(id);
  return { ok: true };
});
