import { cookies } from "next/headers";
import { listPlayers } from "./store";

/** The player last looked at in this browser, or the first one. */
export async function currentPlayer() {
  const players = await listPlayers();
  const saved = (await cookies()).get("player")?.value;
  return players.find((p) => p.id === saved) ?? players[0] ?? null;
}
