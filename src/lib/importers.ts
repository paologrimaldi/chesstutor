import { createHash } from "node:crypto";
import { Chess } from "chess.js";
import { openingOf } from "./openings";
import { speedNames, type Game, type Side, type Speed } from "./types";

export class ImportError extends Error {}
export type NewGame = Omit<Game, "graph" | "playerId">;
const AGENT = { "User-Agent": "chess-tutor/0.1" };

async function get(url: string, site: string, headers: Record<string, string> = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { ...AGENT, ...headers }, signal: AbortSignal.timeout(60_000), cache: "no-store" });
  } catch {
    throw new ImportError(`Could not reach ${site}. Check your internet connection and try again.`);
  }
  if (res.status === 404) throw new ImportError(`${site} has no player with that username.`);
  if (res.status === 429) throw new ImportError(`${site} asked us to slow down. Wait a minute, then import again.`);
  if (!res.ok) throw new ImportError(`${site} answered with an error (${res.status}). Try again later.`);
  return res;
}

const MONTHS = 24;

const checkName = (name: string) => {
  const n = name.trim();
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(n)) throw new ImportError("That does not look like a username. Use letters, digits, - and _.");
  return n;
};

/** Reads one game. Returns null when it has no moves or cannot be read as standard chess. */
function build(pgn: string, extra: Partial<NewGame> & { source: Game["source"]; side: Side }): NewGame | null {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return null;
  }
  const sans = chess.history();
  if (sans.length < 2) return null;
  const h = chess.getHeaders();
  const num = (v?: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null);
  const date = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(h.UTCDate || h.Date || "");
  const custom = Boolean(h.FEN);
  return {
    id: `pgn-${createHash("sha256").update([h.White, h.Black, h.Date, sans.join(" ")].join("|")).digest("hex").slice(0, 16)}`,
    white: h.White || "White", black: h.Black || "Black",
    whiteElo: num(h.WhiteElo), blackElo: num(h.BlackElo), result: h.Result || "*",
    playedAt: date ? `${date[1]}-${date[2]}-${date[3]}T00:00:00.000Z` : null,
    speed: null, opening: custom ? null : openingOf(sans)?.name ?? null, pgn, ...extra,
  };
}

export async function fromChessCom(username: string, speeds: Speed[], max = 30): Promise<NewGame[]> {
  const name = checkName(username).toLowerCase();
  const { archives } = (await (await get(`https://api.chess.com/pub/player/${name}/games/archives`, "Chess.com")).json()) as { archives: string[] };
  const out: NewGame[] = [];
  const wanted = speedNames(speeds);
  // One request at a time, newest month first, as Chess.com asks. Two years is far enough back for a rare speed.
  for (const url of archives.slice(-MONTHS).reverse()) {
    if (out.length >= max) break;
    if (!url.startsWith("https://api.chess.com/")) continue;
    const { games } = (await (await get(url, "Chess.com")).json()) as { games: any[] };
    for (const x of [...games].reverse()) {
      if (out.length >= max) break;
      if (x.rules !== "chess" || !x.pgn || !wanted.includes(x.time_class)) continue;
      const side: Side = x.white.username.toLowerCase() === name ? "white" : "black";
      const game = build(x.pgn, {
        id: `chesscom-${x.uuid ?? String(x.url).split("/").pop()}`, source: "chesscom", side,
        white: x.white.username, black: x.black.username, whiteElo: x.white.rating ?? null, blackElo: x.black.rating ?? null,
        playedAt: new Date(x.end_time * 1000).toISOString(), speed: x.time_class ?? null,
      });
      if (game) out.push(game);
    }
  }
  return out;
}

export async function fromLichess(username: string, speeds: Speed[], max = 30): Promise<NewGame[]> {
  const name = checkName(username);
  const query = new URLSearchParams({
    max: String(max), pgnInJson: "true", clocks: "true", finished: "true",
    perfType: speedNames(speeds).filter((s) => s !== "daily").join(","),
  });
  const res = await get(`https://lichess.org/api/games/user/${name}?${query}`, "Lichess", { Accept: "application/x-ndjson" });
  const out: NewGame[] = [];
  for (const line of (await res.text()).split("\n")) {
    // With several speeds, Lichess can send more games than asked for.
    if (out.length >= max) break;
    if (!line.trim()) continue;
    const x = JSON.parse(line);
    if (x.variant !== "standard" || !x.pgn) continue;
    const who = (p: any) => p?.user?.name ?? (p?.aiLevel ? `Lichess AI level ${p.aiLevel}` : "Anonymous");
    const game = build(x.pgn, {
      id: `lichess-${x.id}`, source: "lichess", white: who(x.players.white), black: who(x.players.black),
      side: who(x.players.white).toLowerCase() === name.toLowerCase() ? "white" : "black",
      whiteElo: x.players.white?.rating ?? null, blackElo: x.players.black?.rating ?? null,
      playedAt: new Date(x.createdAt).toISOString(), speed: x.speed ?? null,
    });
    if (game) out.push(game);
  }
  return out;
}

export function splitPgn(text: string): string[] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  // A new game starts at a block of [Tag "..."] lines that follows a blank line after moves.
  const games: string[] = [];
  let current: string[] = [];
  let inMoves = false;
  for (const line of clean.split("\n")) {
    const tag = /^\[[A-Za-z0-9_]+ "/.test(line);
    if (tag && inMoves) {
      games.push(current.join("\n").trim());
      current = [];
      inMoves = false;
    }
    if (!tag && line.trim()) inMoves = true;
    current.push(line);
  }
  games.push(current.join("\n").trim());
  return games;
}

export function fromPgn(text: string, playerName: string): { games: NewGame[]; unreadable: number } {
  const parts = splitPgn(text);
  if (!parts.length) throw new ImportError("The file is empty. Choose a PGN file with at least one game.");
  if (parts.length > 500) throw new ImportError("That file has more than 500 games. Split it and upload the parts.");
  const me = playerName.trim().toLowerCase();
  const games: NewGame[] = [];
  for (const pgn of parts) {
    const game = build(pgn, { source: "pgn", side: "white" });
    if (!game) continue;
    if (me && game.black.toLowerCase().includes(me) && !game.white.toLowerCase().includes(me)) game.side = "black";
    games.push(game);
  }
  if (!games.length) throw new ImportError("No readable games in that file. It needs to be PGN text with standard chess moves.");
  return { games, unreadable: parts.length - games.length };
}
