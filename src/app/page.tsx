import Link from "next/link";
import { ConnectForm } from "@/components/ConnectForm";
import { Storyboard } from "@/components/Storyboard";
import { CONCEPTS } from "@/lib/concepts";
import { listPlayers } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function Home() {
  const players = await listPlayers();
  const demo = CONCEPTS.missed_fork;
  return (
    <div className="home">
      <div>
        <h1>You keep losing games the same way. See how.</h1>
        <p className="lead">Connect your account. We read your recent games, find the mistakes that keep coming back, and show you each one on the board.</p>
        <ConnectForm />
        {players.length > 0 && (
          <section>
            <h2>Players on this computer</h2>
            <ul className="players">{players.map((p) => <li key={p.id}><Link href={`/p/${p.id}`}>{p.name}</Link> <span className="note">{p.games} {p.games === 1 ? "game" : "games"}</span></li>)}</ul>
          </section>
        )}
      </div>
      <Storyboard fen={demo.fen} view={demo.view} frames={demo.frames} />
    </div>
  );
}
