import { analyzeGame, lichessScale } from "./analyze";
import { latestRating, markFailed, nextUnscanned, saveAnalysis } from "./store";

// One game at a time for everyone, so the computer stays usable. Which games are left is kept in the
// database, so a scan carries on where it stopped after a restart.
const g = globalThis as unknown as { __scanning?: Map<string, string>; __turn?: Promise<unknown> };
const scanning = (g.__scanning ??= new Map());

export const isScanning = (playerId: string) => scanning.has(playerId);

export function startScan(playerId: string): void {
  if (scanning.has(playerId)) return;
  scanning.set(playerId, "");
  const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
    const next = (g.__turn ?? Promise.resolve()).then(work);
    g.__turn = next.catch(() => {});
    return next;
  };
  void (async () => {
    try {
      while (await inTurn(() => scanOne(playerId)));
    } catch (e) {
      console.error("Scan stopped:", e);
    } finally {
      scanning.delete(playerId);
    }
  })();
}

async function scanOne(playerId: string): Promise<boolean> {
  const game = await nextUnscanned(playerId);
  if (!game) return false;
  const elo = lichessScale(await latestRating(playerId, "lichess"), await latestRating(playerId, "chesscom"));
  try {
    const { graph, moments } = await analyzeGame(game, elo);
    await saveAnalysis(game.id, graph, moments);
  } catch (e) {
    console.error(`Could not scan ${game.id}:`, e);
    await markFailed(game.id);
  }
  return true;
}
