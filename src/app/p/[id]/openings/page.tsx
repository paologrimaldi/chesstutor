import Link from "next/link";
import { notFound } from "next/navigation";
import { Board } from "@/components/Board";
import { ScanStatus } from "@/components/ScanStatus";
import { diagnose, percent, pushText, urgency } from "@/lib/openingText";
import { buildRepertoire, type OpeningGroup } from "@/lib/repertoire";
import { isScanning } from "@/lib/scan";
import { getPlayer, listGames, playerMoments, scanCounts } from "@/lib/store";
import { describeStructure } from "@/lib/structures";
import type { Side } from "@/lib/types";
import "../../../openings.css";

export const dynamic = "force-dynamic";
const WHERE = { opening: "Trouble in the first moves", plan: "Trouble with the plan", later: "Lost after the opening", fine: "Holding up well" };
const games = (n: number) => `${n} ${n === 1 ? "game" : "games"}`;

function Score({ of }: { of: { points: number; scored: number; games: number } }) {
  const won = percent(of);
  if (won === null) return <p className="note">{games(of.games)}</p>;
  return <><p>{games(of.games)}, {won}% of the points</p><div className="score" role="img" aria-label={`${won}% of the points`}><span style={{ width: `${won}%` }} /></div></>;
}

function SideGroups({ id, side, groups }: { id: string; side: Side; groups: OpeningGroup[] }) {
  if (!groups.length) return null;
  return (
    <section>
      <h2>With {side === "white" ? "White" : "Black"}</h2>
      <ul className="cards">{groups.map((g) => (
        <li key={g.slug}><Link className="card" href={`/p/${id}/openings/${g.slug}`}>
          <Board small fen={g.fen} view={side} label={`${g.name}: ${g.line.join(" ")}`} />
          <h3>{g.name}</h3>
          <Score of={g} />
          {g.course && <p className={`where ${g.course.where}`}>{WHERE[g.course.where]}</p>}
          {g.repeated.length > 0 && <p>{g.repeated.length === 1 ? "One mistake you repeat" : `${g.repeated.length} mistakes you repeat`}</p>}
        </Link></li>
      ))}</ul>
    </section>
  );
}

export default async function PlayerOpenings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = await getPlayer(id);
  if (!player) notFound();
  const [all, moments, counts] = await Promise.all([listGames(id), playerMoments(id), scanCounts(id)]);
  const r = buildRepertoire(all, moments);
  const first = [...r.groups].filter((g) => urgency(g) > 0).sort((a, b) => urgency(b) - urgency(a))[0];
  return (
    <>
      <div className="head"><h1>Your openings</h1><Link className="btn quiet" href="/openings">Opening database</Link></div>
      <ScanStatus key={`${counts.total}-${isScanning(id)}`} player={id} initial={{ ...counts, running: isScanning(id) }} />
      {!r.groups.length && <p className="empty">{r.games ? "No opening has come up twice yet." : "No games yet."} <Link href="/accounts">Connect an account or add games</Link> to see your openings here.</p>}
      {first && (
        <div className="first">
          <Board small fen={first.fen} view={first.side} label={first.name} />
          <div>
            <p className="why">Most to gain, with {first.side === "white" ? "White" : "Black"}</p>
            <h2>{first.name}</h2>
            <p>{diagnose(first.course, first, first.repeated)}</p>
            {first.push && <p className="tip">{pushText(first.push)}</p>}
            <Link className="btn" href={`/p/${id}/openings/${first.slug}`}>Work on this opening</Link>
          </div>
        </div>
      )}
      <SideGroups id={id} side="white" groups={r.groups.filter((g) => g.side === "white")} />
      <SideGroups id={id} side="black" groups={r.groups.filter((g) => g.side === "black")} />
      {r.structures.length > 0 && (
        <section>
          <h2>The positions you get, and how you handle them</h2>
          <p>Different openings lead to the same pawn structures, and the pawns decide the plan. These are the ones you reach most.</p>
          <ul className="structures">{r.structures.slice(0, 6).map((s) => {
            const about = describeStructure(s.key, s.owner), plan = about.plans[s.side];
            return (
              <li className="panel" key={s.key + s.owner + s.side}>
                <Link href={`/g/${s.example.gameId}`} aria-label={`Open your game against ${s.example.opponent}`}><Board small fen={s.example.fen} view={s.side} label={`${about.name}, from your game against ${s.example.opponent}`} /></Link>
                <div>
                  <h3>{about.name}, with {s.side === "white" ? "White" : "Black"}</h3>
                  <Score of={s} />
                  <p>{diagnose(s.course, s)}</p>
                  {s.push && <p><strong>{pushText(s.push)}</strong></p>}
                  <details><summary>How to play it</summary>
                    <p>{about.what}</p>
                    <p><strong>Aim.</strong> {plan.aim}</p><p><strong>Pieces.</strong> {plan.pieces}</p><p><strong>Avoid.</strong> {plan.avoid}</p>
                  </details>
                  <p className="note">You get it from: {s.openings.join(", ")}.</p>
                </div>
              </li>
            );
          })}</ul>
        </section>
      )}
      {r.habits.length > 0 && (
        <section>
          <h2>Across all your openings</h2>
          <ul className="structures">{r.habits.map((h) => (
            <li className="panel" key={h.key}>
              <Link href={`/g/${h.example.gameId}`}><Board small fen={h.example.fen} view={h.example.side} squares={h.example.squares} label={`Your game against ${h.example.opponent} after ten moves`} /></Link>
              <div>
                <h3>{h.title}</h3>
                <p>It happened in {h.times} of {h.of} games. You won {Math.round(h.score.with * 100)}% of the points in those, and {Math.round(h.score.without * 100)}% in the others.</p>
                <p>{h.tip}</p>
              </div>
            </li>
          ))}</ul>
        </section>
      )}
      {r.rare.length > 0 && <p className="note rare">Played once: {r.rare.map((x) => `${x.name} (${x.side === "white" ? "White" : "Black"})`).join(", ")}.</p>}
    </>
  );
}
