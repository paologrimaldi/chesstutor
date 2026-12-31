// The main menu. Set `ready` to true when a screen exists. Paths are for the player being looked at.
export type NavItem = { key: string; label: string; icon: string; ready: boolean; href: (player: string) => string; needsPlayer: boolean };

export const NAV: NavItem[] = [
  { key: "patterns", label: "Patterns", ready: true, needsPlayer: true, href: (p) => `/p/${p}`, icon: "M4 19V9m5.3 10V5m5.4 14v-7M20 19V8" },
  { key: "openings", label: "Openings", ready: false, needsPlayer: true, href: (p) => `/p/${p}/openings`, icon: "M12 6c-2-1.6-4.7-2-8-2v14c3.3 0 6 .4 8 2 2-1.6 4.7-2 8-2V4c-3.3 0-6 .4-8 2zm0 0v14" },
  { key: "play", label: "Play", ready: true, needsPlayer: true, href: (p) => `/play?player=${p}`, icon: "M9 20h6m-7 0c0-4 2-5 2-8h4c0 3 2 4 2 8zM12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" },
  { key: "games", label: "Games", ready: true, needsPlayer: true, href: (p) => `/p/${p}/games`, icon: "M4 4h16v16H4zM4 12h16M12 4v16" },
  { key: "lessons", label: "Lessons", ready: true, needsPlayer: false, href: () => "/lessons", icon: "M12 4 2 9l10 5 10-5zM6 11.5V16c3 3 9 3 12 0v-4.5" },
];

/** Which menu item a path belongs to. */
export function sectionOf(path: string): string {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "accounts") return "accounts";
  if (parts[0] === "lessons") return "lessons";
  if (parts[0] === "g") return "games";
  if (parts[0] === "play" || parts[0] === "openings") return parts[0];
  if (parts[0] === "p") return NAV.some((n) => n.key === parts[2]) ? parts[2] : "patterns";
  return "";
}
/** The player a path is about. Game ids start with the player's id. */
export function playerIn(path: string): string | null {
  const parts = path.split("/").filter(Boolean);
  return parts[0] === "p" ? parts[1] ?? null : parts[0] === "g" || parts[0] === "play" ? parts[1]?.split("-")[0] ?? null : null;
}
