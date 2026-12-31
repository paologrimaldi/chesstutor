import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./globals.css";

export const metadata: Metadata = { title: "Chess Tutor", description: "Finds the mistakes that keep costing you games, and shows you how to stop making them." };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href="/" className="brand">Chess Tutor</Link>
          <nav><Link href="/lessons">Lessons</Link></nav>
        </header>
        <main>{children}</main>
        <footer>Not affiliated with Chess.com or Lichess. Moves are analysed with Stockfish.</footer>
      </body>
    </html>
  );
}
