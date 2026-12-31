import { Chess, type Move } from "chess.js";
import { pointsFor } from "./patterns";
import type { Game } from "./types";

// How a player tends to play, counted from their own games. No AI is involved, so every number can be shown
// to the player as it is. Small samples are left out rather than reported as habits.

type Scored = { games: number; points: number };
type Costed = { moves: number; loss: number };
export type Style = {
  games: number;
  /** Points over all these games, to compare any group with the rest. */
  points: number;
  castles: { short: number; long: number; never: number };
  /** Games where both sides castled on opposite wings. */
  opposite: Scored;
  queensOff: Scored; queensOn: Scored;
  open: Scored; closed: Scored;
  /** Trades of pieces in the first 30 moves, and how many of them this player started. */
  trades: { all: number; started: number };
  /** Games where the player pushed a pawn in front of their own castled king two squares or more. */
  kingPawns: Scored;
  /** Average winning chance given up per move, by kind of move. */
  cost: Record<"trade" | "pawn" | "piece" | "king", Costed>;
  phases: Record<"opening" | "middlegame" | "endgame", Costed>;
};

const scored = (): Scored => ({ games: 0, points: 0 });
const costed = (): Costed => ({ moves: 0, loss: 0 });

export function styleOf(games: Pick<Game, "pgn" | "side" | "graph" | "result">[]): Style {
  const s: Style = {
    games: 0, points: 0, castles: { short: 0, long: 0, never: 0 }, opposite: scored(), queensOff: scored(), queensOn: scored(), open: scored(), closed: scored(),
    trades: { all: 0, started: 0 }, kingPawns: scored(), cost: { trade: costed(), pawn: costed(), piece: costed(), king: costed() },
    phases: { opening: costed(), middlegame: costed(), endgame: costed() },
  };
  for (const g of games) {
    const points = pointsFor(g);
    if (!g.graph || points === null) continue;
    const board = new Chess();
    try { board.loadPgn(g.pgn); } catch { continue; }
    const moves = board.history({ verbose: true });
    if (moves.length < 30) continue;
    s.games++;
    s.points += points;
    const me = g.side === "white" ? "w" : "b";
    const add = (x: Scored) => { x.games++; x.points += points; };
    const wing = (c: string) => { const m = moves.find((x) => x.color === c && x.san.startsWith("O-O")); return m ? (m.san.startsWith("O-O-O") ? "long" : "short") : "never"; };
    const mine = wing(me), theirs = wing(me === "w" ? "b" : "w");
    s.castles[mine]++;
    if (mine !== "never" && theirs !== "never" && mine !== theirs) add(s.opposite);

    const early = moves[Math.min(moves.length, 40) - 1].after.split(" ")[0];
    add(/q/i.test(early) ? s.queensOn : s.queensOff);
    const mid = new Chess(moves[29].after);
    // Closed: a pair of d- or e-pawns stands face to face. Open: at most one of the four is left.
    const pawn = (sq: string, c: string) => { const p = mid.get(sq as any); return p?.type === "p" && p.color === c; };
    const locked = ["d", "e"].some((f) => [3, 4, 5].some((r) => pawn(`${f}${r}`, "w") && pawn(`${f}${r + 1}`, "b")));
    const centre = ["d", "e"].flatMap((f) => [2, 3, 4, 5, 6, 7].map((r) => mid.get(`${f}${r}` as any))).filter((p) => p?.type === "p").length;
    if (locked) add(s.closed); else if (centre <= 1) add(s.open);

    const castledAt = moves.findIndex((x) => x.color === me && x.san.startsWith("O-O"));
    const front = mine === "short" ? "fgh" : "abc";
    if (castledAt >= 0 && moves.slice(castledAt, 60).some((m) => m.color === me && m.piece === "p" && front.includes(m.from[0]) && !m.captured && Math.abs((me === "w" ? 2 : 7) - Number(m.to[1])) >= 2)) add(s.kingPawns);

    moves.forEach((m, i) => {
      const trade = isTrade(m, moves[i + 1]);
      if (trade && i < 60) { s.trades.all++; if (m.color === me) s.trades.started++; }
      if (m.color !== me || i === 0) return;
      const before = g.graph![i - 1], after = g.graph![i];
      if (before === undefined || after === undefined) return;
      const loss = Math.max(0, before - after);
      const kind = trade ? "trade" : m.captured ? null : m.piece === "p" ? "pawn" : m.piece === "k" ? "king" : "piece";
      if (kind) { s.cost[kind].moves++; s.cost[kind].loss += loss; }
      const heavy = [...m.before.split(" ")[0].toLowerCase()].reduce((n, c) => n + ({ n: 3, b: 3, r: 5, q: 9 }[c] ?? 0), 0);
      const phase = heavy <= 26 ? "endgame" : i < 20 ? "opening" : "middlegame";
      s.phases[phase].moves++;
      s.phases[phase].loss += loss;
    });
  }
  return s;
}

/** A piece taken and taken back at once, for a piece of about the same value. */
function isTrade(m: Move, next: Move | undefined): boolean {
  const v: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };
  return Boolean(m.captured && next?.captured && next.to === m.to && v[m.captured] && v[m.piece] && Math.abs(v[m.captured] - v[m.piece]) <= 1);
}

const MIN = 8;
const pct = (x: Scored) => Math.round((x.points / x.games) * 100);
const avg = (x: Costed) => x.loss / x.moves;

/** True when two results differ by more than luck would easily explain (about two standard errors). */
export function differ(a: Scored, b: Scored): boolean {
  if (a.games < MIN || b.games < MIN) return false;
  return Math.abs(a.points / a.games - b.points / b.games) > 2 * Math.sqrt(0.25 / a.games + 0.25 / b.games);
}
/** Which wing the king usually goes to, in words, so that a raw count is not misread as a habit. */
function habitual({ short, long }: Style["castles"]): string {
  const [more, less, wing, other] = short >= long ? [short, long, "short", "long"] : [long, short, "long", "short"];
  return more + less >= MIN && more >= 2 * less ? ` ${wing[0].toUpperCase()}${wing.slice(1)} is your habit and ${other} is the exception.` : "";
}

/** Nobody starts clearly more of the trades. */
const even = ({ all, started }: Style["trades"]): boolean => Math.abs(started / all - 0.5) <= 0.07;

/** Catches habits that the counts deny: "you often castle long", or "you start many trades" at an even share. */
export function checkHabits(text: string, { castles: { short, long }, trades }: Pick<Style, "castles" | "trades">): string[] {
  const trader = /\byou (?:often |usually )?(?:start|begin|offer|initiate|seek) (?:many|most|a lot of|lots of|plenty of|few) (?:of the )?(?:piece )?trades\b|\byou (?:often|usually) (?:start|begin|offer|initiate) (?:the )?(?:piece )?trades\b/i;
  const traded = trades.all && even(trades) && trader.test(text) ? ["The player starts about as many trades as their opponents, so trading is not a habit of theirs."] : [];
  return [...traded, ...([["long", long, short], ["short", short, long]] as const).flatMap(([wing, count, other]) => {
    const claim = new RegExp(`\\bcastl\\w+ ${wing}\\b[^.]{0,30}\\b(?:often|usually|mostly|like to|habit)\\b|\\b(?:often|usually|mostly|like to) castl\\w+ ${wing}\\b`, "i");
    return count < other && claim.test(text) ? [`The player castled ${wing} ${count} times and the other way ${other} times, so castling ${wing} is not their habit.`] : [];
  })];
}

const UNSURE = " Too few games to be sure.";

/**
 * What the numbers show, in plain sentences. Results that could be luck are marked for the player.
 * With `sureOnly` they are left out, so that the tutor never builds advice on them.
 */
export function styleFacts(s: Style, sureOnly = false): string[] {
  if (s.games < 8) return [];
  const out: string[] = [];
  const { short, long, never } = s.castles;
  out.push(`In ${s.games} games you castled short ${short} times, long ${long} times, and never castled in ${never}.${habitual(s.castles)}`);
  const rest = (a: Scored): Scored => ({ games: s.games - a.games, points: s.points - a.points });
  const say = (text: string, sure: boolean) => { if (sure) out.push(text); else if (!sureOnly) out.push(text + UNSURE); };
  const compare = (a: Scored, b: Scored, x: string, y: string) => {
    if (a.games >= MIN && b.games >= MIN) say(`You score ${pct(a)}% ${x} (${a.games} games) and ${pct(b)}% ${y} (${b.games} games).`, differ(a, b));
  };
  compare(s.queensOff, s.queensOn, "when the queens are off by move 20", "when they stay on");
  compare(s.open, s.closed, "with an open centre", "with a locked centre");
  if (s.opposite.games >= MIN) say(`With kings castled on opposite sides you score ${pct(s.opposite)}% (${s.opposite.games} games).`, differ(s.opposite, rest(s.opposite)));
  if (s.kingPawns.games >= MIN) say(`In ${s.kingPawns.games} games you pushed a pawn in front of your own castled king by two squares or more. You scored ${pct(s.kingPawns)}% in them.`, differ(s.kingPawns, rest(s.kingPawns)));
  if (s.trades.all >= 30) {
    const share = Math.round((s.trades.started / s.trades.all) * 100);
    out.push(`You start ${share}% of the piece trades in your games${even(s.trades) ? ", about as many as your opponents" : ""}.`);
  }
  const kinds = ([["trade", "piece trades"], ["pawn", "quiet pawn moves"], ["piece", "quiet piece moves"]] as const).filter(([k]) => s.cost[k].moves >= 25).sort((a, b) => avg(s.cost[b[0]]) - avg(s.cost[a[0]]));
  if (kinds.length >= 2) out.push(`Winning chance lost per move, on average: ${kinds.map(([k, name]) => `${name} ${avg(s.cost[k]).toFixed(1)}%`).join(", ")}.`);
  const phases = (["opening", "middlegame", "endgame"] as const).filter((p) => s.phases[p].moves >= 25);
  if (phases.length >= 2) out.push(`By phase: ${phases.map((p) => `${p} ${avg(s.phases[p]).toFixed(1)}% per move`).join(", ")}.`);
  return out;
}
