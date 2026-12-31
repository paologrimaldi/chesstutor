import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { Chess } from "chess.js";
import { env } from "./env";
import { uciToSan } from "./position";

// Engines run as separate, unmodified programs that we talk to over the UCI text protocol.
// Keep it that way: their licences (GPL and AGPL) are the reason. See THIRD_PARTY.md.

/** Score from the side to move's point of view. */
export type Score = { cp: number | null; mate: number | null };
export type Line = Score & { moves: string[]; chance: number | null };

export class Uci {
  private child: ChildProcessWithoutNullStreams;
  private listener: ((line: string) => void) | null = null;
  private fail: ((e: Error) => void) | null = null;
  private tail: Promise<unknown> = Promise.resolve();
  private ready: Promise<void>;
  dead = false;

  constructor(command: string, args: string[], private label: string, options: Record<string, string> = {}, startupMs = 30_000) {
    this.child = spawn(command, args, { stdio: "pipe" });
    this.child.stderr.resume();
    this.child.stdin.on("error", () => {});
    const die = (why: string) => {
      this.dead = true;
      this.fail?.(new Error(`${label} stopped: ${why}`));
    };
    this.child.on("error", (e) => die(e.message));
    this.child.on("exit", (code) => die(`exit code ${code}`));
    createInterface({ input: this.child.stdout }).on("line", (l) => this.listener?.(l.trim()));
    this.ready = this.run(["uci"], (l) => l === "uciok", startupMs)
      .then(() => this.run([...Object.entries(options).map(([k, v]) => `setoption name ${k} value ${v}`), "isready"], (l) => l === "readyok", startupMs))
      .then(() => undefined);
    this.ready.catch(() => {});
  }

  private run(commands: string[], done: (line: string) => boolean, timeoutMs: number): Promise<string[]> {
    if (this.dead) return Promise.reject(new Error(`${this.label} is not running`));
    return new Promise((resolve, reject) => {
      const lines: string[] = [];
      const finish = (error?: Error) => {
        clearTimeout(timer);
        this.listener = this.fail = null;
        if (error) reject(error); else resolve(lines);
      };
      const timer = setTimeout(() => { finish(new Error(`${this.label} took too long`)); this.stop(); }, timeoutMs);
      this.fail = finish;
      this.listener = (l) => { lines.push(l); if (done(l)) finish(); };
      this.child.stdin.write(commands.join("\n") + "\n");
    });
  }

  async search(fen: string, opts: { nodes: number; multipv?: number; options?: Record<string, string> }): Promise<Line[]> {
    return parseSearch(fen, await this.go(fen, opts));
  }

  /** The move the engine itself chooses to play, which for Maia is drawn at random from what people play. */
  async pick(fen: string, options: Record<string, string>): Promise<string | null> {
    const last = (await this.go(fen, { nodes: 1, options })).at(-1) ?? "";
    return uciToSan(fen, [/^bestmove (\S+)/.exec(last)?.[1] ?? ""])[0] ?? null;
  }

  private go(fen: string, opts: { nodes: number; multipv?: number; options?: Record<string, string> }): Promise<string[]> {
    const job = this.tail.then(async () => {
      await this.ready;
      return this.run(
        [
          `setoption name MultiPV value ${opts.multipv ?? 1}`,
          ...Object.entries(opts.options ?? {}).map(([k, v]) => `setoption name ${k} value ${v}`),
          `position fen ${fen}`, `go nodes ${opts.nodes}`,
        ],
        (l) => l.startsWith("bestmove"), 90_000,
      );
    });
    this.tail = job.catch(() => {});
    return job;
  }

  stop() { this.dead = true; this.child.kill(); }
}

export function parseSearch(fen: string, lines: string[]): Line[] {
  const best = new Map<number, Line>();
  for (const l of lines) {
    if (!l.startsWith("info") || / (lowerbound|upperbound)\b/.test(l)) continue;
    const pv = / pv (.+)$/.exec(l);
    if (!pv) continue;
    const cp = / score cp (-?\d+)/.exec(l);
    const mate = / score mate (-?\d+)/.exec(l);
    const rank = Number(/ multipv (\d+)/.exec(l)?.[1] ?? 1);
    // Maia reports move probabilities; accept the common spellings and leave it unknown otherwise.
    const chance = / (?:policy|prob|probability|p) ([\d.]+)%?/i.exec(l);
    best.set(rank, {
      cp: cp ? Number(cp[1]) : null, mate: mate ? Number(mate[1]) : null,
      moves: uciToSan(fen, pv[1].trim().split(/\s+/)), chance: chance ? Number(chance[1]) : null,
    });
  }
  const out = [...best.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v).filter((v) => v.moves.length);
  if (!out.length) {
    const move = /^bestmove (\S+)/.exec(lines.at(-1) ?? "")?.[1];
    const moves = move && move !== "(none)" ? uciToSan(fen, [move]) : [];
    if (moves.length) out.push({ cp: null, mate: null, moves, chance: null });
  }
  return out;
}

/** Chance of winning, 0 to 100. Same curve Lichess uses to turn engine scores into winning chances. */
export function winChance(s: Score): number {
  if (s.mate !== null) return s.mate > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, s.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Result of a finished position for the side to move, or null if play goes on. */
export function finished(fen: string): Score | null {
  const board = new Chess(fen);
  if (board.isCheckmate()) return { cp: null, mate: 0 };
  if (board.isStalemate() || board.isInsufficientMaterial()) return { cp: 0, mate: null };
  return null;
}

const POOL = 3;
const g = globalThis as unknown as { __stockfish?: Uci[]; __next?: number; __playing?: Uci[]; __nextPlaying?: number; __maia?: Uci | null };

function startStockfish(): Uci {
  if (env.stockfishPath) return new Uci(env.stockfishPath, [], "Stockfish", { Hash: "64" });
  const bundled = path.join(process.cwd(), "node_modules", "stockfish", "bin", "stockfish-19-lite-single.js");
  if (!existsSync(bundled)) throw new Error("Stockfish is missing. Run npm install.");
  return new Uci(process.execPath, [bundled], "Stockfish", { Hash: "32" });
}

export function stockfish(fen: string, opts: { nodes: number; multipv?: number }): Promise<Line[]> {
  const pool = (g.__stockfish ??= []);
  const i = (g.__next = ((g.__next ?? -1) + 1) % POOL);
  if (!pool[i] || pool[i].dead) pool[i] = startStockfish();
  return pool[i].search(fen, opts);
}

/** Engines kept for games in progress, so that reading a player's old games never makes them wait for a move. */
export function stockfishNow(fen: string, opts: { nodes: number; multipv?: number }): Promise<Line[]> {
  const pool = (g.__playing ??= []);
  const i = (g.__nextPlaying = ((g.__nextPlaying ?? -1) + 1) % 2);
  if (!pool[i] || pool[i].dead) pool[i] = startStockfish();
  return pool[i].search(fen, opts);
}

export function stopEngines() {
  for (const e of [...(g.__stockfish ?? []), ...(g.__playing ?? [])]) e?.stop();
  g.__playing = undefined;
  g.__maia?.stop();
  g.__stockfish = undefined;
  g.__maia = undefined;
}

function maia(): Uci {
  if (!g.__maia || g.__maia.dead) {
    const [command, ...args] = env.maiaCommand!.split(/\s+/);
    g.__maia = new Uci(command, args, "Maia", {}, 180_000);
  }
  return g.__maia;
}

/** One move a person at this Lichess rating might play here. Null when Maia is not set up or fails. */
export async function humanMove(fen: string, elo: number): Promise<string | null> {
  if (!env.maiaCommand) return null;
  try {
    return await maia().pick(fen, { Elo: String(elo), Temperature: "0.8" });
  } catch (e) {
    console.error("Maia is unavailable:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Moves people at this Lichess rating tend to play. Null when Maia is not set up or fails. */
export async function humanMoves(fen: string, elo: number): Promise<{ san: string; chance: number | null }[] | null> {
  if (!env.maiaCommand) return null;
  try {
    const lines = await maia().search(fen, { nodes: 1, multipv: 4, options: { Elo: String(elo) } });
    return lines.map((l) => ({ san: l.moves[0], chance: l.chance }));
  } catch (e) {
    console.error("Maia is unavailable:", e instanceof Error ? e.message : e);
    return null;
  }
}
