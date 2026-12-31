"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { Player } from "@/lib/types";
import { NAV, playerIn, sectionOf } from "./nav";

const Footer = () => <footer>Not affiliated with Chess.com or Lichess. Moves are analysed with Stockfish.</footer>;
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

export function Shell({ players, saved, children }: { players: Player[]; saved: string | null; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const known = (id: string | null) => players.find((p) => p.id === id);
  const player = known(playerIn(path)) ?? known(saved) ?? players[0];
  const section = sectionOf(path);
  // Remember who is being looked at, so pages without a player in their address know it too.
  useEffect(() => { if (player) document.cookie = `player=${player.id}; path=/; max-age=31536000; samesite=lax`; }, [player]);
  if (!player && section !== "lessons") return <main className="welcome">{children}<Footer /></main>;
  const items = NAV.filter((n) => n.ready && (player || !n.needsPlayer));
  const accounts = [player?.chesscom && "Chess.com", player?.lichess && "Lichess"].filter(Boolean).join(" and ");
  return (
    <div className="shell">
      <header className="side">
        <Link href="/" className="brand"><span className="mark" aria-hidden="true" />Chess Tutor</Link>
        <nav className="menu" aria-label="Main">
          {items.map((n) => (
            <Link key={n.key} href={n.href(player?.id ?? "")} aria-current={section === n.key ? "page" : undefined}><Icon d={n.icon} />{n.label}</Link>
          ))}
        </nav>
        <div className="who">
          {players.length > 1 && player ? (
            <select aria-label="Player" value={player.id} onChange={(e) => router.push(`/p/${e.target.value}`)}>
              {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          ) : <strong>{player?.name}</strong>}
          <span className="linked">{accounts ? `Connected to ${accounts}` : "No online account yet"}</span>
          <Link className={accounts ? "connect-link" : "connect-link wanted"} href="/accounts" aria-current={section === "accounts" ? "page" : undefined}>{accounts ? "Accounts" : "Connect account"}</Link>
        </div>
      </header>
      <main>{children}<Footer /></main>
    </div>
  );
}
