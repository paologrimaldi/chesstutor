import Link from "next/link";
import { notFound } from "next/navigation";
import { Board } from "@/components/Board";
import { PatternCoach } from "@/components/PatternCoach";
import { Storyboard } from "@/components/Storyboard";
import { CONCEPTS } from "@/lib/concepts";
import { buildReport } from "@/lib/patterns";
import { marksOf } from "@/lib/marks";
import { moveLabel, play } from "@/lib/position";
import { getNote, getPlayer, listGames, playerMoments } from "@/lib/store";
import { coverFrame } from "@/lib/storyboard";
import { hasKey } from "@/lib/tutor";
import { isTheme, THEMES } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PatternPage({ params }: { params: Promise<{ id: string; theme: string }> }) {
  const { id, theme } = await params;
  const player = await getPlayer(id);
  if (!player || !isTheme(theme)) notFound();
  const [games, moments, note] = await Promise.all([listGames(id), playerMoments(id), getNote(id, theme)]);
  const report = buildReport(games, moments);
  const pattern = [...report.patterns, ...report.once].find((p) => p.theme === theme);
  const recurring = report.patterns.some((p) => p.theme === theme);
  const concept = CONCEPTS[theme];
  const examples = (pattern?.examples ?? []).slice(0, 12).map((x) => moments.find((m) => m.id === x)!);
  return (
    <>
      <p className="note"><Link href={`/p/${id}`}>Back to {player.name}’s patterns</Link></p>
      <div className="split">
        <Storyboard fen={concept.fen} view={concept.view} frames={concept.frames} />
        <div className="words">
          <h1>{THEMES[theme]}</h1>
          <p className="lead">{concept.what}</p>
          <p className="rule">{concept.habit}</p>
        </div>
      </div>
      <section><h2>In your own games</h2>
        {examples.length ? (
          <ul className="examples">{examples.map((m) => {
            const frame = coverFrame(m.facts);
            const game = games.find((g) => g.id === m.gameId)!;
            return <li key={m.id}><Link href={`/g/${m.gameId}?m=${encodeURIComponent(m.id)}`}>
              <Board small story fen={play(m.facts.fenBefore, frame.path)!.fen} view={m.facts.side} {...marksOf(frame)} label={`After ${m.facts.played}`} />
              <strong>{moveLabel(m.facts.ply, m.facts.played)}</strong> against {game.side === "white" ? game.black : game.white}
            </Link></li>;
          })}</ul>
        ) : <p className="empty">This has not come up in the games we have read.</p>}
      </section>
      {recurring && <PatternCoach player={id} theme={theme} initial={note} canAsk={hasKey()} />}
    </>
  );
}
