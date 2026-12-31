import { explore, readPath } from "@/lib/explorer";
import { answer } from "@/lib/http";
import { ownMoves } from "@/lib/repertoire";
import { getPlayer, listGames } from "@/lib/store";
import { TutorError } from "@/lib/tutor";

export const GET = (req: Request) => answer(async () => {
  const q = new URL(req.url).searchParams;
  const at = readPath(q.get("moves") ?? "");
  if (!at) throw new TutorError("That line has a move that is not legal, or is too long.");
  const band = Math.max(0, Math.min(3, Number(q.get("band")) || 0));
  const player = q.get("player") ? await getPlayer(q.get("player")!) : null;
  const side = q.get("side") === "black" ? "black" : "white";
  const games = player ? (await listGames(player.id)).filter((g) => g.side === side) : [];
  return explore(at.path, at.fen, band, ownMoves(games, at.fen));
});
