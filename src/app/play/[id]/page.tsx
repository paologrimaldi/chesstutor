import { notFound, redirect } from "next/navigation";
import { PlayGame } from "@/components/PlayGame";
import { stateOf } from "@/lib/game";
import { getGame } from "@/lib/store";
import { hasKey } from "@/lib/tutor";
import "../play.css";

export const dynamic = "force-dynamic";

export default async function GameInProgress({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const state = await stateOf(id);
  if (!state) {
    if (await getGame(id)) redirect(`/g/${id}`);
    notFound();
  }
  return <PlayGame key={id} start={state} canAsk={hasKey()} />;
}
