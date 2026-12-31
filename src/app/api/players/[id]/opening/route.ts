import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { explainOpening } from "@/lib/openingCoach";
import { buildRepertoire } from "@/lib/repertoire";
import { getPlayer, listGames, playerMoments } from "@/lib/store";
import { TutorError } from "@/lib/tutor";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => answer(async () => {
  const { opening } = await readBody(req, z.object({ opening: z.string() }));
  const player = await getPlayer((await params).id);
  if (!player) throw new TutorError("That player does not exist any more. Reload the page.");
  const [games, moments] = await Promise.all([listGames(player.id), playerMoments(player.id)]);
  const group = buildRepertoire(games, moments).groups.find((g) => g.slug === opening);
  if (!group) throw new TutorError("There are too few games in this opening to compare. Import more games first.");
  if (games.filter((g) => g.graph && group.gameIds.includes(g.id)).length < 2) throw new TutorError("These games are still being analysed. Try again when at least two are ready.");
  return explainOpening(player.id, group, games);
});
