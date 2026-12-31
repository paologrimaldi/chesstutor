import { z } from "zod";
import { checkMarks, checkText } from "./checker";
import { getDb } from "./db";
import { finished } from "./engine";
import { bestLines } from "./engineCache";
import { guideBySlug } from "./openingGuides";
import { diagnose, pushText } from "./openingText";
import { pointsFor } from "./patterns";
import { describePieces, moveLabel, play, sideName, toMove } from "./position";
import { openingSteps, type OpeningGroup } from "./repertoire";
import { structureOf } from "./structures";
import { askChecked, playerOf } from "./tutor";
import type { EngineLine, Frame, Game } from "./types";

// The tutor's own look at one opening: it compares several of the player's games and says what to do differently.

/** A picture from one of the player's games. */
export type CoachPicture = Frame & { gameId: string };
/** A game the tutor compared. The text calls them "game 1", "game 2" and so on, in this order. */
export type ComparedGame = { id: string; opponent: string; points: number | null };
export type OpeningNote = {
  diagnosis: string; plan: string; change: string; rule: string;
  /** A position where following the rule would be a mistake, which Stockfish confirmed. */
  unless: { text: string; gameId: string; path: string[] } | null;
  pictures: CoachPicture[]; games: ComparedGame[];
};
/** One of the player's costliest moves in a game, with what Stockfish would have played. ply counts half-moves before it. */
type Costly = { game: number; ply: number; played: string; drop: number; better: EngineLine[]; punished: string };

const text = { type: "string" };
const kind = { type: "string", enum: ["good", "danger", "idea"] };
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const SCHEMA = object({
  diagnosis: text, plan: text, change: text, rule: text,
  unless: object({ game: { type: "integer" }, moves: { type: "integer" }, avoid: text, text }),
  turn: object({ moment: { type: "integer" }, move: text, why: text }),
  pictures: { type: "array", items: object({
    game: { type: "integer" }, moves: { type: "integer" }, caption: text,
    arrows: { type: "array", items: object({ from: text, to: text, kind }) }, squares: { type: "array", items: object({ square: text, kind }) },
  }) },
});
const Kind = z.enum(["good", "danger", "idea"]);
const Note = z.object({
  diagnosis: z.string().min(1), plan: z.string().min(1), change: z.string().min(1), rule: z.string().min(1), 
  unless: z.object({ game: z.number().int(), moves: z.number().int(), avoid: z.string(), text: z.string() }),
  turn: z.object({ moment: z.number().int(), move: z.string(), why: z.string() }),
  pictures: z.array(z.object({
    game: z.number().int(), moves: z.number().int(), caption: z.string().min(1),
    arrows: z.array(z.object({ from: z.string(), to: z.string(), kind: Kind })), squares: z.array(z.object({ square: z.string(), kind: Kind })),
  })).min(1),
});

const TASK = `The player keeps reaching this opening. Compare the games above the way a strong coach would after looking through a student's file. They know the rules, the basic tactics and general advice such as "develop" or "castle early", so do not give any of that. Talk about what is specific here: the pawn structure, which pieces are good or bad because of it, squares, pawn pushes and their timing, and what this player's moves show they misunderstood. Fields:
- diagnosis: what this player gets wrong or misses in these positions, in at most 65 words. Point to what the games share. If the games share little, say so. Build it on the costly moments, because those decided the games, and say how a game ended when it matters: a game that was won is not proof of a mistake. Say why a game was won or lost only from its turning points, and mention a costly moment even when the opponent let it go unpunished.
- plan: the plan that fits this structure and how their pieces should be placed to carry it out, in at most 65 words.
- turn: the costly moment that teaches the most about this opening. moment is its number in the lists above, move is one of the better moves listed for it, and why says in at most 25 words what that move does for the position. Prefer a moment whose lesson returns in other games. If no costly moments are listed, use moment 0 and leave move and why empty.
- change: the one concrete thing to do differently in the next game, with the moment to do it, in at most 35 words. It must be the lesson of the turn. A move that Stockfish does not list as better is not advice: never recommend one, here or in a picture.
- rule: one sentence of at most 14 words to remember. It must be about this structure and must not be generic. No notation.
- unless: a position from the games, with the player to move, where the move that the rule asks for would be a mistake. game is its number, moves is how many half-moves have been played, avoid is that wrong move, and text says in at most 20 words what on the board makes it wrong, without recommending another move. Stockfish checks it. If the games show no clear case, use game 0, moves 0 and leave avoid and text empty. That is the normal answer.
- pictures: one to three positions from the games that show it. game is the game's number, moves is how many half-moves have been played (between 8 and the last one listed). caption is at most 30 words and says what to see in that position. Each shows a different position, and none shows the position of the turn, which gets its own picture. arrows start on a piece standing there and point to a square it attacks, guards or can move to, at most three. squares: at most four. "danger" is what hurts the player, "good" what helps, "idea" what to notice.
Use at most two moves in notation in each field, and none in captions unless needed.`;

export async function getOpeningNote(playerId: string, slug: string): Promise<OpeningNote | null> {
  const [row] = await (await getDb()).query(`select note from notes where player_id = $1 and theme = $2`, [playerId, `opening:${slug}`]);
  const note = row?.note as OpeningNote | undefined;
  // Notes written before the games were listed speak of "game 2" without saying which one that is.
  return note?.games && typeof note.unless !== "string" ? note : null;
}

const words = (t: string) => t.trim().split(/\s+/).length;
const OUTCOME = (points: number | null) => (points === null ? "The result is unknown" : points === 1 ? "The player won" : points === 0 ? "The player lost" : "The game was drawn");

/** The same position twice teaches nothing new. */
const distinct = (list: CoachPicture[]) => list.filter((x, i) => list.findIndex((y) => y.path.join() === x.path.join()) === i);

/** The opponent's biggest gifts in one game, so that a win is explained by what really decided it. */
async function turningPoints(game: Game, steps: NonNullable<ReturnType<typeof openingSteps>>): Promise<string[]> {
  const graph = game.graph ?? [];
  const gifts = graph.slice(0, steps.length).flatMap((after, ply) => ((ply % 2 === 0) !== (game.side === "white") && ply >= 1 && after - graph[ply - 1] >= 15 ? [{ ply, from: graph[ply - 1], to: after }] : []))
    .sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, 3).sort((a, b) => a.ply - b.ply);
  return Promise.all(gifts.map(async ({ ply, from, to }) => {
    const [best] = await bestLines(steps[ply].before);
    return `Turning point: at half-move ${ply + 1} the opponent went wrong with ${moveLabel(ply, steps[ply].san)}, and the player's winning chance rose from ${Math.round(from)}% to ${Math.round(to)}%.${best && best.moves[0] !== steps[ply].san ? ` The opponent should have played ${best.moves[0]}${best.mate === 1 ? ", checkmate" : ""}.` : ""}`;
  }));
}

/** Null when Stockfish agrees that the move is a mistake there, otherwise what is wrong with the claim. */
async function wrongException(fen: string, avoid: string): Promise<string | null> {
  const at = play(fen, [avoid]);
  if (!at) return `${avoid} is not a legal move in that position. Correct it, or leave the exception out.`;
  const [best] = await bestLines(fen), [reply] = await bestLines(at.fen);
  const over = finished(at.fen), after = over ? (over.mate === 0 ? 100 : 50) : 100 - reply.win;
  return best.win - after >= 6 ? null : `Stockfish finds ${avoid} good enough in that position, so it is no exception. Leave the exception out.`;
}

/** The three moves of the player that cost most in one game, in the order they were played. */
function costlyMoves(game: Game, length: number): { ply: number; drop: number }[] {
  const graph = game.graph ?? [];
  return graph.slice(0, length).flatMap((after, ply) => ((ply % 2 === 0) === (game.side === "white") && ply >= 4 ? [{ ply, drop: graph[ply - 1] - after }] : []))
    .filter((x) => x.drop >= 8).sort((a, b) => b.drop - a.drop).slice(0, 3).sort((a, b) => a.ply - b.ply);
}

export async function explainOpening(playerId: string, group: OpeningGroup, games: Game[]): Promise<OpeningNote> {
  // The games that went worst say most, but one that went well shows the difference.
  const loss = (x: Game) => Math.min(...(x.graph ?? [50]).slice(0, 50));
  const own = group.gameIds.flatMap((id) => games.filter((x) => x.id === id && x.graph)).sort((a, b) => loss(a) - loss(b));
  const chosen = own.length > 4 ? [...own.slice(0, 3), own.at(-1)!] : own;
  const read = chosen.flatMap((x) => { const steps = openingSteps(x); return steps ? [{ game: x, steps }] : []; });
  const fens = new Set<string>();
  const parts: string[] = [];
  const costly: Costly[] = [];
  for (const [i, { game, steps }] of read.entries()) {
    for (const s of steps) fens.add(s.after);
    const at = Math.min(24, steps.length);
    const fen = steps[at - 1].after;
    const [best] = await bestLines(fen);
    if (best) for (const s of play(fen, best.moves)?.steps ?? []) fens.add(s.fen);
    const swings = await turningPoints(game, steps);
    const compared: Costly[] = [];
    for (const { ply, drop } of costlyMoves(game, steps.length)) {
      const lines = await bestLines(steps[ply].before);
      const better = lines.filter((l) => l.moves[0] !== steps[ply].san && lines[0].win - l.win <= 3);
      // A deeper look sometimes finds the played move as good as any.
      if (!better.length || lines[0].moves[0] === steps[ply].san) continue;
      const [reply] = await bestLines(steps[ply].after), next = steps[ply + 1]?.san;
      const punished = !reply ? "" : `. The strongest reply was ${reply.moves[0]}${reply.mate === 1 ? ", checkmate" : reply.mate && reply.mate > 0 ? `, which forces checkmate in ${reply.mate}` : ""}${!next ? "" : next === reply.moves[0] ? ", and the opponent played it" : `. The opponent played ${next} instead`}`;
      if (reply) for (const s of play(steps[ply].after, reply.moves)?.steps ?? []) fens.add(s.fen);
      compared.push({ game: i, ply, drop, played: steps[ply].san, better, punished });
      for (const l of better) for (const s of play(steps[ply].before, l.moves)?.steps ?? []) fens.add(s.fen);
    }
    const chance = (ply: number) => (game.graph?.[ply - 1] === undefined ? null : Math.round(game.graph[ply - 1]));
    parts.push([
      `GAME ${i + 1}: the player is ${sideName(game.side)}, rated ${playerOf(game).elo ?? "unknown"} on ${playerOf(game).site}. ${OUTCOME(pointsFor(game))}.`,
      `Moves: ${steps.map((s, ply) => `[${ply + 1}] ${ply % 2 ? s.san : moveLabel(ply, s.san)}`).join(" ")}`,
      `The player's winning chance after half-move ${[10, 16, 20, 24, 30, 36, 42, 50].flatMap((p) => (chance(p) === null ? [] : [`${p}: ${chance(p)}%`])).join(", ")}.`,
      `Position after half-move ${at}. ${describePieces(fen)} Structure: ${structureOf(fen)?.name ?? "no standard name"}.`,
      best ? `Best play from there according to Stockfish, ${sideName(toMove(fen))} to move: ${best.moves.slice(0, 10).join(" ")}.` : "",
      ...swings,
      ...compared.map((c) => `Costly moment ${costly.push(c)}: at half-move ${c.ply + 1} the player chose ${moveLabel(c.ply, c.played)} and lost about ${Math.round(c.drop)} points of winning chance${c.punished}. Better according to Stockfish: ${c.better.map((l) => l.moves.slice(0, 6).join(" ")).join("; or ")}.`),
    ].filter(Boolean).join("\n"));
  }
  const guide = (group.lessons[0] && guideBySlug(group.lessons[0])?.[group.side].plan) || null;
  const prompt = [
    `Opening: ${group.variation}. The player had ${sideName(group.side)} in ${group.games} games and won ${group.points} of ${group.scored} points.`,
    diagnose(group.course, group, group.repeated), group.push ? pushText(group.push) : "",
    ...group.repeated.slice(0, 3).map((s) => `Repeated mistake: after ${s.path.join(" ")} the player chose ${s.played} in ${s.times} of ${s.faced} games, losing about ${Math.round(s.drop)} points of winning chance each time.`),
    guide ? `The usual plan for this side, for games that went that way: ${guide.aim} ${guide.trade}` : "",
    ...parts, TASK,
  ].filter(Boolean).join("\n\n");
  const known = [...fens];
  const note = await askChecked<z.infer<typeof Note>, OpeningNote>("opening", prompt, SCHEMA, Note, async (n) => {
    const errors: string[] = [];
    for (const [field, limit, moves] of [["diagnosis", 80, 3], ["plan", 80, 3], ["change", 45, 3], ["rule", 18, 0]] as const) {
      if (words(n[field]) > limit) errors.push(`${field} is too long. Shorten it to the limit in the task.`);
      errors.push(...checkText(n[field], known, { maxMoves: moves }).map((e) => `${field}: ${e}`));
    }
    let unless: OpeningNote["unless"] = null;
    if (n.unless.text.trim()) {
      const from = read[n.unless.game - 1], at = from?.steps[n.unless.moves - 1];
      if (!at || (toMove(at.after) !== from.game.side)) errors.push("unless: point to a position from the games in which the player is to move, or leave it out.");
      else {
        const wrong = await wrongException(at.after, n.unless.avoid);
        if (wrong) errors.push(`unless: ${wrong}`);
        if (words(n.unless.text) > 26) errors.push("unless: use at most 20 words.");
        errors.push(...checkText(n.unless.text, [at.after], { maxMoves: 1 }).map((e) => `unless: ${e}`));
        unless = { text: n.unless.text.trim(), gameId: from.game.id, path: from.steps.slice(0, n.unless.moves).map((s) => s.san) };
      }
    }
    const turn = costly[n.turn.moment - 1], turnFrames: CoachPicture[] = [];
    if (!turn && costly.length) errors.push(`turn: moment must be a number from 1 to ${costly.length}.`);
    if (turn) {
      const { game, steps } = read[turn.game], line = turn.better.find((l) => l.moves[0] === n.turn.move);
      if (!line) errors.push(`turn: move must be one of ${turn.better.map((l) => l.moves[0]).join(", ")}.`);
      else {
        const { before } = steps[turn.ply], arrow = (san: string) => play(before, [san])!.steps[0].move, best = arrow(line.moves[0]), played = arrow(turn.played);
        if (!n.turn.why.trim() || words(n.turn.why) > 32) errors.push("turn: why must have between 1 and 25 words.");
        errors.push(...checkText(n.turn.why, [before, ...play(before, line.moves)!.steps.map((s) => s.fen)], { maxMoves: 1 }).map((e) => `turn: ${e}`));
        turnFrames.push({
          gameId: game.id, path: steps.slice(0, turn.ply).map((s) => s.san), squares: [],
          arrows: [{ from: played.from, to: played.to, kind: "danger" }, { from: best.from, to: best.to, kind: "good" }],
          caption: `You played ${turn.played}. Better was ${line.moves[0]}. ${n.turn.why}`,
        });
      }
    }
    if (n.pictures.length > 3) errors.push("Send at most three pictures.");
    const pictures = n.pictures.map((x, i) => {
      const from = read[x.game - 1];
      const where = (e: string) => `Picture ${i + 1}: ${e}`;
      if (!from) { errors.push(where(`there is no game ${x.game}.`)); return null; }
      if (x.moves < 8 || x.moves > from.steps.length) { errors.push(where(`moves must be between 8 and ${from.steps.length}.`)); return null; }
      const fen = from.steps[x.moves - 1].after;
      if (words(x.caption) > 38) errors.push(where("the caption is too long. Use at most 30 words."));
      errors.push(...[...checkMarks(x.arrows, x.squares, fen), ...checkText(x.caption, [fen], { maxMoves: 1 })].map(where));
      return { gameId: from.game.id, path: from.steps.slice(0, x.moves).map((s) => s.san), arrows: x.arrows, squares: x.squares, caption: x.caption };
    });
    return errors.length ? { errors } : { ok: { diagnosis: n.diagnosis, plan: n.plan, change: n.change, rule: n.rule, unless,
      pictures: distinct([...turnFrames, ...pictures.flatMap((x) => (x ? [x] : []))]),
      games: read.map(({ game: x }) => ({ id: x.id, opponent: x.side === "white" ? x.black : x.white, points: pointsFor(x) })),
    } };
  });
  await (await getDb()).query(
    `insert into notes (player_id, theme, note) values ($1,$2,$3) on conflict (player_id, theme) do update set note = excluded.note`, [playerId, `opening:${group.slug}`, JSON.stringify(note)]);
  return note;
}
