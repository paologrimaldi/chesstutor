import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import type { Side } from "./types";

// Reads the lasting features of a position from the board alone: pawns, squares, files, pieces and kings.
// The engine says which move is better. This says what is different about the two positions, in words a
// coach would use. Everything here is a fixed rule, so what it reports can be relied on as a fact.

const FILES = "abcdefgh";
const fileOf = (s: string) => FILES.indexOf(s[0]);
const at = (file: number, rank: number) => `${FILES[file]}${rank}` as Square;
const other = (c: Color): Color => (c === "w" ? "b" : "w");
/** Rank as that side sees it: 1 is its own back row. */
const rel = (s: string, c: Color) => (c === "w" ? Number(s[1]) : 9 - Number(s[1]));
const NAMES: Record<PieceSymbol, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const LONG = { w: "White", b: "Black" } as const;
export const colorOf = (s: Side): Color => (s === "white" ? "w" : "b");
const isLight = (s: string) => (fileOf(s) + Number(s[1])) % 2 === 0;

type Placed = { type: PieceSymbol; square: Square };
export type SideRead = {
  isolated: Square[]; doubled: Square[]; backward: Square[]; passed: Square[];
  /** Squares in enemy territory, held by an own pawn, that no enemy pawn can ever attack. */
  outposts: Square[];
  /** Own minor pieces standing on such a square. */
  posted: Placed[];
  /** Bishops shut in by their own fixed pawns. */
  badBishops: Square[];
  /** Developed or not, pieces that reach almost nothing. */
  idle: { type: PieceSymbol; square: Square; reach: number }[];
  bishopPair: boolean;
  /** Files with a rook or queen on them that have no own pawn. */
  heldFiles: string[];
  /** Pawn moves that hit an enemy pawn at once. */
  breaks: { from: Square; to: Square; hits: Square }[];
  king: { square: Square; cover: number; openFiles: string[] };
};
export type Reading = { w: SideRead; b: SideRead; open: string[]; halfOpen: { w: string[]; b: string[] }; queens: boolean };

export function read(fen: string): Reading {
  const board = new Chess(fen);
  const all = board.board().flat().filter((p) => p !== null);
  const own = (c: Color, t?: PieceSymbol) => all.filter((p) => p.color === c && (!t || p.type === t));
  const pawns = { w: own("w", "p").map((p) => p.square), b: own("b", "p").map((p) => p.square) };
  const onFile = (c: Color, f: number) => pawns[c].filter((s) => fileOf(s) === f);
  const files = [0, 1, 2, 3, 4, 5, 6, 7];
  const open = files.filter((f) => !onFile("w", f).length && !onFile("b", f).length);
  const half = (c: Color) => files.filter((f) => !onFile(c, f).length && onFile(other(c), f).length);

  /** True when a pawn of colour c could one day attack the square by walking up a neighbouring file. */
  const canBeHitBy = (c: Color, s: Square) => [-1, 1].some((d) => onFile(c, fileOf(s) + d).some((p) => rel(p, c) < rel(s, c)));
  const pawnHits = (c: Color, s: Square) => board.attackers(s, c).some((a) => board.get(a)!.type === "p");

  const side = (c: Color): SideRead => {
    const e = other(c);
    const mine = pawns[c];
    const up = c === "w" ? 1 : -1;
    const alone = (s: Square) => !onFile(c, fileOf(s) - 1).length && !onFile(c, fileOf(s) + 1).length;
    const passed = mine.filter((s) => ![-1, 0, 1].some((d) => onFile(e, fileOf(s) + d).some((p) => rel(p, c) > rel(s, c))));
    const backward = mine.filter((s) => {
      if (alone(s) || passed.includes(s)) return false;
      const neighbours = [-1, 1].flatMap((d) => onFile(c, fileOf(s) + d));
      const front = at(fileOf(s), Number(s[1]) + up);
      // Every neighbour has gone past it, and the square in front belongs to an enemy pawn's reach.
      return neighbours.every((n) => rel(n, c) > rel(s, c)) && pawnHits(e, front) && !onFile(e, fileOf(s)).some((p) => rel(p, c) > rel(s, c));
    });
    const outposts: Square[] = [];
    for (const f of files) for (const r of [4, 5, 6]) {
      const s = at(f, c === "w" ? r : 9 - r);
      if (pawnHits(c, s) && !canBeHitBy(e, s) && board.get(s)?.type !== "p") outposts.push(s);
    }
    const reach = (p: Placed) => {
      let n = 0;
      for (const f of files) for (let r = 1; r <= 8; r++) {
        const s = at(f, r);
        if (board.get(s)?.color !== c && board.attackers(s, c).includes(p.square) && !pawnHits(e, s)) n++;
      }
      return n;
    };
    const minors = [...own(c, "n"), ...own(c, "b")];
    const bishops = own(c, "b");
    const blocked = (s: Square) => { const front = board.get(at(fileOf(s), Number(s[1]) + up)); return Boolean(front) && (front!.color === e || front!.type === "p"); };
    const breaks: SideRead["breaks"] = [];
    for (const s of mine) {
      const steps = rel(s, c) === 2 ? [1, 2] : [1];
      for (const n of steps) {
        const to = at(fileOf(s), Number(s[1]) + up * n);
        if (board.get(to)) break;
        for (const d of [-1, 1]) {
          const hit = fileOf(to) + d;
          if (hit < 0 || hit > 7 || rel(to, c) > 7) continue;
          const target = at(hit, Number(to[1]) + up);
          if (board.get(target)?.color === e && board.get(target)?.type === "p") breaks.push({ from: s, to, hits: target });
        }
      }
    }
    const king = own(c, "k")[0].square;
    const near = [-1, 0, 1].map((d) => fileOf(king) + d).filter((f) => f >= 0 && f < 8);
    return {
      isolated: mine.filter(alone), doubled: mine.filter((s) => onFile(c, fileOf(s)).length > 1), backward, passed,
      outposts, posted: minors.filter((p) => outposts.includes(p.square)).map(({ type, square }) => ({ type, square })),
      badBishops: bishops.filter((b) => {
        const same = mine.filter((s) => isLight(s) === isLight(b.square));
        // Four own pawns on its colour, two of them stuck in the middle, and few squares left to go to.
        return same.length >= 4 && same.filter((s) => "cdef".includes(s[0]) && blocked(s)).length >= 1 && reach(b) <= 4;
      }).map((b) => b.square),
      idle: all.filter((p) => p.color === c && "nbr".includes(p.type)).map((p) => ({ type: p.type, square: p.square, reach: reach(p) }))
        .filter((p) => p.reach <= 2).sort((x, y) => x.reach - y.reach),
      bishopPair: bishops.length >= 2 && own(e, "b").length < 2,
      heldFiles: files.filter((f) => !onFile(c, f).length && [...own(c, "r"), ...own(c, "q")].some((p) => fileOf(p.square) === f)).map((f) => FILES[f]),
      breaks,
      king: {
        square: king,
        cover: near.filter((f) => onFile(c, f).some((s) => { const d = rel(s, c) - rel(king, c); return d === 1 || d === 2; })).length,
        openFiles: near.filter((f) => !onFile(c, f).length).map((f) => FILES[f]),
      },
    };
  };
  return {
    w: side("w"), b: side("b"), open: open.map((f) => FILES[f]),
    halfOpen: { w: half("w").map((f) => FILES[f]), b: half("b").map((f) => FILES[f]) }, queens: all.some((p) => p.type === "q"),
  };
}

const list = (xs: string[]) => xs.join(", ");

/** Every piece and pawn under attack, with who attacks and who guards it. This settles what a piece already sees. */
export function describeContacts(fen: string): string {
  const board = new Chess(fen);
  const names = (squares: Square[]) => squares.map((s) => `${NAMES[board.get(s)!.type]} ${s}`).join(", ");
  const lines = board.board().flat().filter((p) => p && p.type !== "k").flatMap((p) => {
    const hit = board.attackers(p!.square, other(p!.color));
    if (!hit.length) return [];
    const guards = board.attackers(p!.square, p!.color);
    return [`${LONG[p!.color]} ${NAMES[p!.type]} ${p!.square}: attacked by ${names(hit)}; ${guards.length ? `guarded by ${names(guards)}` : "unguarded"}`];
  });
  return lines.length ? `  Under attack. ${lines.join(". ")}.` : "  Nothing is under attack.";
}

/** The lasting features of a position, one line per side, for the tutor to build on. */
export function describeReading(fen: string): string {
  const r = read(fen);
  const about = (c: Color) => {
    const s = r[c];
    const parts = [
      s.isolated.length && `isolated pawns ${list(s.isolated)}`, s.doubled.length && `doubled pawns ${list(s.doubled)}`,
      s.backward.length && `backward pawns ${list(s.backward)}`, s.passed.length && `passed pawns ${list(s.passed)}`,
      s.outposts.length && `outposts (held by an own pawn, no enemy pawn can ever attack them) ${list(s.outposts)}`,
      s.posted.length && `already standing on an outpost: ${list(s.posted.map((p) => `${NAMES[p.type]} ${p.square}`))}`,
      s.badBishops.length && `bishop shut in by its own pawns: ${list(s.badBishops)}`,
      s.idle.length && `pieces with two safe squares or fewer: ${list(s.idle.map((p) => `${NAMES[p.type]} ${p.square}`))}`,
      s.bishopPair && "has the bishop pair", s.heldFiles.length && `rook or queen on an open or half-open file: ${list(s.heldFiles)}`,
      s.breaks.length && `pawn breaks available: ${list(s.breaks.map((b) => `${b.from}-${b.to} hits ${b.hits}`))}`,
      `king on ${s.king.square} with ${s.king.cover} covering pawns${s.king.openFiles.length ? `, no own pawn on the ${list(s.king.openFiles)} file${s.king.openFiles.length > 1 ? "s" : ""} beside it` : ""}`,
    ];
    return `  ${LONG[c]}: ${parts.filter(Boolean).join("; ")}.`;
  };
  return [r.open.length ? `  Open files: ${list(r.open)}.` : "  No open files.", about("w"), about("b"), describeContacts(fen)].join("\n");
}

export type Shift = "weak_pawns" | "outpost" | "piece_quality" | "king_cover" | "files" | "passed_pawn";

/** What one side has gained or lost between two positions, for example the ends of two engine lines. */
export function shifts(worse: string, better: string, side: Side): { kind: Shift; text: string; weight: number }[] {
  const c = colorOf(side), e = other(c);
  const a = read(worse), b = read(better);
  const out: { kind: Shift; text: string; weight: number }[] = [];
  const weak = (r: Reading, x: Color) => new Set([...r[x].isolated, ...r[x].backward, ...r[x].doubled]).size;
  const pawns = weak(a, c) - weak(b, c), theirs = weak(b, e) - weak(a, e);
  if (pawns >= 1) out.push({ kind: "weak_pawns", weight: pawns, text: `the player ends with ${weak(a, c)} weak pawns instead of ${weak(b, c)}` });
  if (theirs >= 1) out.push({ kind: "weak_pawns", weight: theirs * 0.8, text: `the opponent escapes with ${weak(a, e)} weak pawns instead of ${weak(b, e)}` });
  if (a[e].posted.length > b[e].posted.length) out.push({ kind: "outpost", weight: 2, text: `the opponent gets a ${NAMES[a[e].posted[0].type]} on the outpost ${a[e].posted[0].square}` });
  if (b[c].posted.length > a[c].posted.length) out.push({ kind: "outpost", weight: 2, text: `the player no longer gets a ${NAMES[b[c].posted[0].type]} on the outpost ${b[c].posted[0].square}` });
  const bad = (r: Reading, x: Color) => r[x].badBishops.length + r[x].idle.length;
  if (bad(a, c) > bad(b, c)) out.push({ kind: "piece_quality", weight: bad(a, c) - bad(b, c), text: `more of the player's pieces are stuck (${bad(a, c)} instead of ${bad(b, c)})` });
  if (a[e].bishopPair && !b[e].bishopPair) out.push({ kind: "piece_quality", weight: 1, text: "the opponent gets the bishop pair" });
  if (a.queens && b[c].king.cover > a[c].king.cover) out.push({ kind: "king_cover", weight: b[c].king.cover - a[c].king.cover, text: `the player's king has ${a[c].king.cover} covering pawns instead of ${b[c].king.cover}` });
  if (a[e].heldFiles.length > b[e].heldFiles.length) out.push({ kind: "files", weight: 1, text: `the opponent holds the ${list(a[e].heldFiles)} file${a[e].heldFiles.length > 1 ? "s" : ""}` });
  if (b[c].heldFiles.length > a[c].heldFiles.length) out.push({ kind: "files", weight: 1, text: `the player gives up the ${list(b[c].heldFiles.filter((f) => !a[c].heldFiles.includes(f)))} file` });
  const far = (r: Reading, x: Color) => r[x].passed.filter((s) => rel(s, x) >= 5).length;
  if (far(a, e) > far(b, e)) out.push({ kind: "passed_pawn", weight: 2, text: "the opponent gets an advanced passed pawn" });
  if (far(b, c) > far(a, c)) out.push({ kind: "passed_pawn", weight: 2, text: "the player misses getting an advanced passed pawn" });
  return out.sort((x, y) => y.weight - x.weight);
}
