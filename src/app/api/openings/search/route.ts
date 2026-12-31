import { searchOpenings } from "@/lib/book";
import { answer } from "@/lib/http";

export const GET = (req: Request) => answer(async () => ({ found: searchOpenings((new URL(req.url).searchParams.get("q") ?? "").slice(0, 80)) }));
