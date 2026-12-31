import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { chaptersFor } from "@/components/openingChapters";
import { OpeningCoach } from "@/components/OpeningCoach";
import { OpeningLesson, type Chapter } from "@/components/OpeningLesson";
import { Board } from "@/components/Board";
import { studySlip } from "@/lib/engineCache";
import { getOpeningNote } from "@/lib/openingCoach";
import { guideBySlug } from "@/lib/openingGuides";
import { diagnose, percent, pushText } from "@/lib/openingText";
import { moveLabel, play } from "@/lib/position";
import { buildRepertoire, type OpeningGroup, type Slip } from "@/lib/repertoire";
import { getPlayer, listGames, playerMoments } from "@/lib/store";
import { autoFrames } from "@/lib/storyboard";
import { describeStructure, structureOf } from "@/lib/structures";
import { hasKey } from "@/lib/tutor";
import { THEMES, type Game, type Moment } from "@/lib/types";
import "../../../../openings.css";

export const dynamic = "force-dynamic";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const explore = (path: string[], side: string) => `/openings?moves=${encodeURIComponent(path.join(","))}&side=${side}`;

async function Slips({ group, games, moments }: { group: OpeningGroup; games: Game[]; moments: Moment[] }) {
  const repeated = group.repeated.slice(0, 4), wanted = [...repeated, ...group.single.slice(0, Math.max(0, 3 - repeated.length))];
  const chapters: Chapter[] = [];
  for (const s of wanted) {
    const saved = moments.find((m) => m.id === s.momentId);
    const facts = saved?.facts ?? await studySlip(s, play(s.fen, [s.played])!.fen, group.variation);
    if (!facts) continue;
    chapters.push({ key: `${s.ply}${s.played}${s.fen}`, label: `${moveLabel(s.ply, s.played)}${s.times > 1 ? `, ${s.times} times` : ""}`, view: group.side, fen: s.fen, frames: autoFrames(facts), text: <SlipText slip={s} games={games} better={facts.better[0].moves[0]} theme={facts.theme === "other" ? null : THEMES[facts.theme]} /> });
  }
  if (!chapters.length) return <p className="empty">No opening mistake stands out in these games. Work on the plan below instead.</p>;
  return <OpeningLesson label="Your mistakes in this opening" chapters={chapters} />;
}

function SlipText({ slip: s, games, better, theme }: { slip: Slip; games: Game[]; better: string; theme: string | null }) {
  const played = s.gameIds.flatMap((id) => games.filter((g) => g.id === id));
  return (
    <>
      <h3>{moveLabel(s.ply, s.played)}, where {better} was better</h3>
      <p className="lead">{s.faced > 1 ? s.times === s.faced ? `You reached this position in ${s.faced} games and played this move every time.` : `You reached this position in ${s.faced} games and played this move in ${s.times} of them.` : "This came up in one game."} It cost you about {Math.round(s.drop)} points of winning chance{s.times > 1 ? " each time" : ""}.</p>
      {theme && <p>Kind of mistake: {theme.toLowerCase()}.</p>}
      <p className="actions">
        {s.momentId && <Link className="btn" href={`/g/${s.momentId.slice(0, s.momentId.lastIndexOf("-"))}?m=${encodeURIComponent(s.momentId)}`}>Talk it through with the tutor</Link>}
        <Link className="btn quiet" href={explore(s.path, s.side)}>See this position in the database</Link>
      </p>
      <p className="note">Your {played.length === 1 ? "game" : "games"}: {played.map((g, i) => <span key={g.id}>{i ? ", " : ""}<Link href={`/g/${g.id}`}>against {g.side === "white" ? g.black : g.white}</Link></span>)}</p>
    </>
  );
}

/** Accounts for the games that the cards leave out. */
function Others({ group }: { group: OpeningGroup }) {
  const { path, replies, rest } = group.fork!;
  const other = group.games - [...replies, ...rest].reduce((n, r) => n + r.games, 0);
  if (!rest.length && !other) return null;
  return (
    <p className="note lesson-more">
      {rest.length > 0 && <>Less often: {rest.map((r, i) => <span key={r.san}>{i ? ", " : ""}<Link href={explore([...path, r.san], group.side)}>{moveLabel(path.length, r.san)}</Link> ({r.games} {r.games === 1 ? "game" : "games"})</span>)}. </>}
      {other > 0 && `${other} more ${other === 1 ? "game" : "games"} reached this opening by another order of moves.`}
    </p>
  );
}

export default async function PlayerOpening({ params }: { params: Promise<{ id: string; opening: string }> }) {
  const { id, opening } = await params;
  const player = await getPlayer(id);
  if (!player) notFound();
  const [games, moments, note] = await Promise.all([listGames(id), playerMoments(id), getOpeningNote(id, opening)]);
  const group = buildRepertoire(games, moments).groups.find((g) => g.slug === opening);
  if (!group) notFound();
  const [guide, ...more] = group.lessons.flatMap((l) => guideBySlug(l) ?? []);
  const won = percent(group), side = group.side === "white" ? "White" : "Black";
  const found = structureOf(group.fen), structure = found && describeStructure(found.key, found.owner);
  return (
    <>
      <p className="note"><Link href={`/p/${id}/openings`}>Your openings</Link></p>
      <div className="opening-head panel">
        <Board small fen={group.fen} view={group.side} label={group.line.join(" ")} />
        <div>
          <h1>{group.name}, with {side}</h1>
          <p className="note">{group.games} games{won === null ? "" : `, ${won}% of the points`}. {group.variation !== group.name && <>Most often the {group.variation}. </>}<Link href={explore(group.line, group.side)}>Open it in the database</Link></p>
          <p className="lead">{diagnose(group.course, group, group.repeated)}</p>
          {group.push && <p><strong>{pushText(group.push)}</strong></p>}
        </div>
      </div>
      <section>
        <h2>{group.repeated.length ? "Mistakes you repeat here" : "Your costliest moves here"}</h2>
        <Suspense fallback={<p className="empty">Stockfish is checking the better moves.</p>}><Slips group={group} games={games} moments={moments} /></Suspense>
      </section>
      <OpeningCoach player={id} opening={group.slug} side={group.side} initial={note} canAsk={hasKey()} />
      {guide ? (
        <section>
          <h2>How to play it{guide.name === group.name ? "" : `: ${guide.name}`}</h2>
          <OpeningLesson label="Lesson" chapters={chaptersFor(guide, group.side)} />
          {more.length > 0 && <p className="note lesson-more">Some of these games went another way: {more.map((m, i) => <span key={m.slug}>{i ? ", " : ""}<Link href={`/openings/${m.slug}`}>{m.name}</Link></span>)}.</p>}
        </section>
      ) : structure && (
        <section className="panel">
          <h2>{structure.name}</h2>
          <p>{structure.what}</p>
          <p><strong>Aim.</strong> {structure.plans[group.side].aim}</p><p><strong>Pieces.</strong> {structure.plans[group.side].pieces}</p><p><strong>Avoid.</strong> {structure.plans[group.side].avoid}</p>
        </section>
      )}
      {group.fork && (
        <section>
          <h2>What your opponents answer</h2>
          <p>After {group.fork.path.map((san, i) => (i % 2 ? san : moveLabel(i, san))).join(" ")} your opponents split. Prepare for the ones that beat you.</p>
          <ul className="cards">{group.fork.replies.map((x) => {
            const at = play(START, [...group.fork!.path, x.san])!, m = at.steps.at(-1)!.move, p = percent(x);
            return <li key={x.san}><Link className="card" href={explore([...group.fork!.path, x.san], group.side)}>
              <Board small fen={at.fen} view={group.side} squares={[{ square: m.from, kind: "idea" }, { square: m.to, kind: "idea" }]} label={`After ${x.san}`} />
              <h3>{moveLabel(group.fork!.path.length, x.san)}</h3>
              <p>{x.games} {x.games === 1 ? "game" : "games"}{p === null ? "" : `, ${p}% of the points`}</p>
            </Link></li>;
          })}</ul>
          <Others group={group} />
        </section>
      )}
    </>
  );
}
