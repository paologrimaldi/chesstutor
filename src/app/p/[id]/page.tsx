import Link from "next/link";
import { notFound } from "next/navigation";
import { Board } from "@/components/Board";
import { GameList } from "@/components/GameList";
import { ScanStatus } from "@/components/ScanStatus";
import { CONCEPTS } from "@/lib/concepts";
import { PortraitCoach } from "@/components/PortraitCoach";
import { buildReport, type Pattern, type Report } from "@/lib/patterns";
import { marksOf } from "@/lib/marks";
import { moveLabel, play } from "@/lib/position";
import { styleFacts, styleOf } from "@/lib/style";
import { hasKey } from "@/lib/tutor";
import { isScanning } from "@/lib/scan";
import { gamesBySource, getPlayer, getPortrait, listGames, playerMoments, scanCounts } from "@/lib/store";
import { coverFrame } from "@/lib/storyboard";
import { THEMES, type Moment } from "@/lib/types";

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const points = (n: number) => (n >= 0.95 ? `about ${n.toFixed(1).replace(".0", "")} ${n.toFixed(1) === "1.0" ? "point" : "points"}` : "less than a point");

/** Patterns shown before the rest are folded away. */
const SHOWN = 8;

function habits(r: Report): string[] {
  const total = r.phases.opening + r.phases.middlegame + r.phases.endgame;
  const out: string[] = [];
  if (total >= 8) {
    const [phase, n] = Object.entries(r.phases).sort((a, b) => b[1] - a[1])[0];
    out.push(`${n} of your ${total} costly mistakes came in the ${phase}.`);
  }
  if (r.lowClock.known >= 8 && r.lowClock.low >= r.lowClock.known / 10) out.push(`${r.lowClock.low} of ${r.lowClock.known} came with less than a tenth of your time left.`);
  if (r.leads.had >= 3) out.push(`You were clearly winning in ${r.leads.had} games and did not win ${r.leads.slipped} of them.`);
  return out;
}

function Example({ moment }: { moment: Moment }) {
  const frame = coverFrame(moment.facts);
  return <Board small story fen={play(moment.facts.fenBefore, frame.path)!.fen} view={moment.facts.side} {...marksOf(frame)} label="One of your own games" />;
}

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = await getPlayer(id);
  if (!player) notFound();
  const [games, moments, counts, sources] = await Promise.all([listGames(id), playerMoments(id), scanCounts(id), gamesBySource(id)]);
  const off = Object.values(sources).reduce((a, b) => a + b, 0) - games.length;
  const report = buildReport(games, moments);
  const byId = new Map(moments.map((m) => [m.id, m]));
  const [first, ...rest] = report.patterns;
  const notes = habits(report);
  const [facts, portrait] = [styleFacts(styleOf(games)), await getPortrait(id)];
  const example = (p: Pattern) => byId.get(p.examples[0])!;
  const card = (p: Pattern) => (
    <li key={p.theme}><Link className="card" href={`/p/${id}/${p.theme}`}>
      <Example moment={example(p)} />
      <h3>{THEMES[p.theme]}</h3>
      <p>{times(p.count)[0].toUpperCase() + times(p.count).slice(1)}, {points(p.cost)}</p>
      <div className="meter" role="img" aria-label="Cost compared with your most costly pattern"><span style={{ width: `${Math.max(4, (p.cost / first.cost) * 100)}%` }} /></div>
    </Link></li>
  );
  return (
    <>
      <div className="head">
        <h1>What keeps costing you games</h1>
        <p className="note">From {report.games} {report.games === 1 ? "game" : "games"}{off > 0 && `, leaving out ${off} at speeds you turned off`}. <Link href="/accounts">Change accounts or speeds</Link></p>
      </div>
      <ScanStatus key={`${counts.total}-${isScanning(id)}`} player={id} initial={{ ...counts, running: isScanning(id) }} />
      {first ? (
        <div className="first">
          <Example moment={example(first)} />
          <div>
            <p className="why">Work on this first</p>
            <h2>{THEMES[first.theme]}</h2>
            <p>It happened {times(first.count)} in {first.games} of your {report.games} games and cost you {points(first.cost)}.</p>
            <p className="tip">{CONCEPTS[first.theme].habit}</p>
            <Link className="btn" href={`/p/${id}/${first.theme}`}>Show me how to fix it</Link>
          </div>
        </div>
      ) : <p className="empty">{!counts.total ? <>No games yet. <Link href="/accounts">Connect Chess.com or Lichess, or add a file</Link>.</> : counts.done < counts.total ? "No pattern yet. A mistake counts as a pattern once it shows up three times in at least two games." : <>No mistake came up often enough to call it a pattern. <Link href="/accounts">Add more games</Link> to look further back.</>}</p>}
      {facts.length > 0 && <PortraitCoach player={id} initial={portrait} facts={facts} canAsk={hasKey()} moments={portrait ? Object.fromEntries(portrait.priorities.flatMap((p) => { const m = byId.get(p.moment); return m ? [[p.moment, { game: m.gameId, label: moveLabel(m.facts.ply, m.facts.played) }]] : []; })) : {}} />}
      {rest.length > 0 && (
        <section>
          <h2>Then these</h2>
          <ul className="cards">{rest.slice(0, SHOWN).map(card)}</ul>
          {rest.length > SHOWN && <details className="more"><summary>{rest.length - SHOWN} more, each less costly</summary><ul className="cards">{rest.slice(SHOWN).map(card)}</ul></details>}
          <p className="note" style={{ marginTop: "1rem" }}>
            {report.once.length > 0 && <>Seen too rarely to call a pattern: {report.once.map((p, i) => <span key={p.theme}>{i ? ", " : ""}<Link href={`/p/${id}/${p.theme}`}>{THEMES[p.theme].toLowerCase()}</Link></span>)}. </>}
            {report.other > 0 && <>{report.other} more costly {report.other === 1 ? "mistake fits" : "mistakes fit"} none of these.</>}
          </p>
        </section>
      )}
      {notes.length > 0 && <section className="panel"><h2>When it happens</h2><ul className="plain">{notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
      {games.length > 0 && (
        <section>
          <div className="head"><h2>Latest games</h2><Link href={`/p/${id}/games`}>All games</Link></div>
          <GameList games={games.slice(0, 5)} />
        </section>
      )}
    </>
  );
}
