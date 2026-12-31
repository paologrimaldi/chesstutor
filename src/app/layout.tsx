import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/kalam/400.css";
import { Shell } from "@/components/Shell";
import { listPlayers } from "@/lib/store";
import "./globals.css";

export const metadata: Metadata = { title: "Chess Tutor", description: "Finds the mistakes that keep costing you games, and shows you how to stop making them." };

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  const [players, jar] = await Promise.all([listPlayers(), cookies()]);
  return (
    <html lang="en">
      <body>
        <Shell players={players} saved={jar.get("player")?.value ?? null}>{children}</Shell>
      </body>
    </html>
  );
}
