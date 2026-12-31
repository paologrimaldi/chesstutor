// Counts what people play in the opening and writes data/openings/stats.json.gz.
//
//   node scripts/build-opening-stats.mjs <file or address of a .pgn or .pgn.zst> [games to count]
//
// Meant for the monthly files at database.lichess.org (public domain, CC0). A file is read as a stream and the
// download stops once enough games are counted. Only counts are kept: no games and no player names.
import { createReadStream, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { Readable, Transform } from "node:stream";
import zlib from "node:zlib";
import { Chess } from "chess.js";
import { Decompress } from "fzstd";

const [source, wanted = "1500000"] = process.argv.slice(2);
if (!source) { console.error("Give the file or address of a Lichess game file."); process.exit(1); }
const WANTED = Number(wanted);
const PLIES = 22;
/** Never reads more than this much of a file. */
const MAX_BYTES = 1_000_000_000;
const TRIM_EVERY = 250_000;

const band = (elo) => (elo < 1400 ? 0 : elo < 1800 ? 1 : elo < 2200 ? 2 : 3);
const RESULT = { "1-0": 0, "1/2-1/2": 1, "0-1": 2 };
const node = () => ({ n: 0, t: null, next: null });

async function input() {
  let raw;
  if (/^https:\/\//.test(source)) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`${source} answered ${res.status}`);
    raw = Readable.fromWeb(res.body);
  } else raw = createReadStream(source);
  let read = 0;
  raw.on("data", (chunk) => { read += chunk.length; if (read > MAX_BYTES) raw.destroy(); });
  if (!source.endsWith(".zst")) return { text: raw, stop: () => raw.destroy() };
  // Node's own zstd reader stops after the first part of these many-part files, so use a library that reads them all.
  const unzip = new Transform({
    readableHighWaterMark: 1 << 20,
    transform(chunk, _, done) { try { parts.push(chunk); done(); } catch (e) { done(e); } },
  });
  const parts = new Decompress((data) => { if (data.length) unzip.push(Buffer.from(data)); });
  raw.on("error", () => {});
  raw.on("close", () => unzip.end());
  unzip.on("error", (e) => console.error("Stopped unpacking:", e.message));
  raw.pipe(unzip);
  return { text: unzip, stop: () => { raw.destroy(); unzip.destroy(); } };
}

const root = node();
let games = 0, tags = {};

function count(line) {
  const { Event = "", WhiteElo, BlackElo, Result, Variant, FEN } = tags;
  tags = {};
  const white = Number(WhiteElo), black = Number(BlackElo);
  if (!/Rated (Blitz|Rapid|Classical)/i.test(Event) || Variant || FEN || !(Result in RESULT) || !white || !black || Math.abs(white - black) > 300) return;
  const sans = line.replace(/\{[^}]*\}/g, " ").split(/\s+/).filter((w) => /^[a-hKQRBNO]/.test(w)).slice(0, PLIES).map((w) => w.replace(/[?!]+$/, ""));
  if (sans.length < 6) return;
  games++;
  const slot = band((white + black) / 2) * 3 + RESULT[Result];
  let at = root;
  for (const san of sans) {
    at.next ??= new Map();
    let to = at.next.get(san);
    if (!to) at.next.set(san, (to = node()));
    to.n++;
    (to.t ??= new Uint32Array(12))[slot]++;
    at = to;
  }
}

/** Drops lines seen almost never, so that memory stays small. */
function trim(at, least) {
  if (!at.next) return;
  for (const [san, to] of at.next) if (to.n < least) at.next.delete(san); else trim(to, least);
  if (!at.next.size) at.next = null;
}

const { text, stop } = await input();
for await (const line of createInterface({ input: text, crlfDelay: Infinity })) {
  const tag = /^\[(\w+) "(.*)"\]$/.exec(line);
  if (tag) { tags[tag[1]] = tag[2]; continue; }
  if (!line.startsWith("1.")) continue;
  const before = games;
  count(line);
  if (games !== before && games % TRIM_EVERY === 0) { trim(root, 3); console.log(`${games} games counted`); }
  if (games >= WANTED) break;
}
stop();
if (!games) { console.error("No rated blitz, rapid or classical games found in that file."); process.exit(1); }

// Different move orders meet in the same position, so counts are added up per position.
const LEAST = Math.max(5, Math.round(games / 25_000));
const positions = new Map();
(function walk(at, board) {
  if (!at.next) return;
  const key = board.fen().split(" ").slice(0, 4).join(" ");
  for (const [san, to] of at.next) {
    if (to.n < Math.max(2, LEAST / 5)) continue;
    let move;
    try { move = board.move(san); } catch { continue; }
    if (!positions.has(key)) positions.set(key, new Map());
    const moves = positions.get(key);
    const sum = moves.get(move.san) ?? new Array(12).fill(0);
    to.t.forEach((v, i) => { sum[i] += v; });
    moves.set(move.san, sum);
    walk(to, board);
    board.undo();
  }
})(root, new Chess());

const out = {};
for (const [key, moves] of positions) {
  const kept = [...moves].map(([san, t]) => [san, t, t.reduce((a, b) => a + b, 0)]).filter(([, , n]) => n >= LEAST / 5).sort((a, b) => b[2] - a[2]);
  if (kept.reduce((a, [, , n]) => a + n, 0) < LEAST) continue;
  out[key] = Object.fromEntries(kept.map(([san, t]) => [san, [0, 3, 6, 9].map((i) => t.slice(i, i + 3))]));
}
const file = path.join(import.meta.dirname, "..", "data", "openings", "stats.json.gz");
const body = zlib.gzipSync(JSON.stringify({ source: path.basename(source), games, positions: out }), { level: 9 });
writeFileSync(file, body);
console.log(`Counted ${games} games. Kept ${Object.keys(out).length} positions in ${(body.length / 1e6).toFixed(1)} MB.`);
process.exit(0);
