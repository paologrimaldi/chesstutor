import Link from "next/link";
import { redirect } from "next/navigation";
import { ConnectForm } from "@/components/ConnectForm";
import { Storyboard } from "@/components/Storyboard";
import { CONCEPTS } from "@/lib/concepts";
import { currentPlayer } from "@/lib/current";

export default async function Home() {
  const player = await currentPlayer();
  if (player) redirect(`/p/${player.id}`);
  const demo = CONCEPTS.missed_fork;
  return (
    <div className="home">
      <div>
        <p className="brand"><span className="mark" aria-hidden="true" />Chess Tutor</p>
        <h1>You keep losing games the same way. See how.</h1>
        <p className="lead">Connect your account. We read your recent games, find the mistakes that keep coming back, and show you each one on the board.</p>
        <ConnectForm />
        <p>Or <Link href="/play">play a game against the tutor</Link> first.</p>
      </div>
      <Storyboard fen={demo.fen} view={demo.view} frames={demo.frames} />
    </div>
  );
}
