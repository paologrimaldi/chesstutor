import Link from "next/link";
import { notFound } from "next/navigation";
import { Board } from "@/components/Board";
import { ScanStatus } from "@/components/ScanStatus";
import { UpdateGames } from "@/components/UpdateGames";
import { buildReport, pointsFor, type Report } from "@/lib/patterns";
import { play } from "@/lib/position";
import { isScanning } from "@/lib/scan";
import { getPlayer, listGames, playerMoments, scanCounts } from "@/lib/store";
import { coverFrame } from "@/lib/storyboard";
import { THEMES } from "@/lib/types";

export const dynamic = "force-dynamic";

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const points = (n: number) => (n >= 0.95 ? `about ${n.toFixed(1).replace(".0", "")} ${n.toFixed(1) === "1.0" ? "point" : "points"}` : "less than a point");

function habits(r: Report): string[] {
  const total = r.phases.opening + r.phases.middlegame + r.phases.endgame;
  const out: string[] = [];
  if (total >= 8) {
    const [phase, n] = Object.entries(r.phases).sort((a, b) => b[1] - a[1])[0];
    out.push(`${n} of your ${total} costly mistakes came in the ${phase}.`);
  }
  if (r.lowClock.known >= 8) out.push(`${r.lowClock.low} of ${r.lowClock.known} came with less than a tenth of your time left.`);
  if (r.leads.had >= 3) out.push(`You were clearly winning in ${r.leads.had} games and did not win ${r.leads.slipped} of them.`);
  return out;
}

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = await getPlayer(id);
  if (!player) notFound();
  const [games, moments, counts] = await Promise.all([listGames(id), playerMoments(id), scanCounts(id)]);
  const report = buildReport(games, moments);
  const byId = new Map(moments.map((m) => [m.id, m]));
  const top = report.patterns[0]?.cost ?? 1;
  const notes = habits(report);
  return (
    <>
      <h1>{player.name}: what keeps costing you games</h1>
      <ScanStatus key={`${counts.total}-${isScanning(id)}`} player={id} initial={{ ...counts, running: isScanning(id) }} />
      {(player.chesscom || player.lichess) && <UpdateGames player={player} />}
      {report.patterns.length ? (
        <ol className="patterns">
          {report.patterns.map((p) => {
            const m = byId.get(p.examples[0])!;
            const frame = coverFrame(m.facts);
            return (
              <li key={p.theme}>
                <Link href={`/p/${id}/${p.theme}`}>
                  <Board small fen={play(m.facts.fenBefore, frame.path)!.fen} view={m.facts.side} arrows={frame.arrows} squares={frame.squares} label={`Your example: ${THEMES[p.theme]}`} />
                  <div>
                    <h2>{THEMES[p.theme]}</h2>
                    <p>{p.count} times in {p.games} of {report.games} games. It cost you {points(p.cost)}.</p>
                    <div className="cost" style={{ width: `${Math.max(4, (p.cost / top) * 100)}%` }} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : <p className="empty">{counts.done < counts.total ? "No pattern yet. A mistake counts as a pattern once it shows up three times in at least two games." : "No mistake came up often enough to call it a pattern. Import more games to look further back."}</p>}
      {report.once.length > 0 && <p className="note">Also seen, but too rarely to call a pattern: {report.once.map((p, i) => <span key={p.theme}>{i ? ", " : ""}<Link href={`/p/${id}/${p.theme}`}>{THEMES[p.theme].toLowerCase()}</Link> ({times(p.count)})</span>)}.</p>}
      {report.other > 0 && <p className="note">{report.other} more costly {report.other === 1 ? "mistake fits" : "mistakes fit"} none of these patterns. You can find them in the games below.</p>}
      {notes.length > 0 && <section><h2>When it happens</h2><ul className="plain">{notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
      {report.openings.length > 0 && (
        <section><h2>Your openings</h2>
          <div className="scroll"><table><thead><tr><th>Opening</th><th>You play</th><th>Games</th><th>Points won</th></tr></thead>
            <tbody>{report.openings.map((o) => <tr key={o.side + o.name}><td>{o.name}</td><td>{o.side === "white" ? "White" : "Black"}</td><td>{o.games}</td><td>{o.score} of {o.games}</td></tr>)}</tbody></table></div>
        </section>
      )}
      <section><h2>Your games</h2>
        <div className="scroll"><table><thead><tr><th>Game</th><th>Result</th><th>Opening</th><th>Date</th><th>Costly mistakes</th></tr></thead>
          <tbody>{games.map((g) => {
            const p = pointsFor(g);
            return <tr key={g.id}>
              <td>{g.graph ? <Link href={`/g/${g.id}`}>{g.white} – {g.black}</Link> : `${g.white} – ${g.black}`}</td>
              <td>{p === null ? "Unfinished" : p === 1 ? "Won" : p === 0 ? "Lost" : "Drawn"}</td>
              <td>{g.opening ?? ""}</td><td>{g.playedAt?.slice(0, 10) ?? ""}</td>
              <td>{g.graph ? g.moments : g.failed ? "Could not be read" : "Not read yet"}</td></tr>;
          })}</tbody></table></div>
      </section>
    </>
  );
}
