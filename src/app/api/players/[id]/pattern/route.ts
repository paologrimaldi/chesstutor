import { z } from "zod";
import { answer, readBody } from "@/lib/http";
import { buildReport } from "@/lib/patterns";
import { getPlayer, listGames, playerMoments } from "@/lib/store";
import { explainPattern, TutorError } from "@/lib/tutor";
import { isTheme } from "@/lib/types";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => answer(async () => {
  const { theme } = await readBody(req, z.object({ theme: z.string() }));
  const player = await getPlayer((await params).id);
  if (!player || !isTheme(theme)) throw new TutorError("That pattern does not exist any more. Reload the page.");
  const [games, moments] = await Promise.all([listGames(player.id), playerMoments(player.id)]);
  const pattern = buildReport(games, moments).patterns.find((p) => p.theme === theme);
  if (!pattern) throw new TutorError("There are too few examples to say what connects them. Import more games first.");
  const examples = pattern.examples.slice(0, 5).map((id) => {
    const moment = moments.find((m) => m.id === id)!;
    return { moment, game: games.find((g) => g.id === moment.gameId)! };
  });
  return explainPattern(player, theme, examples, pattern.count);
});
