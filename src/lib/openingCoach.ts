import { z } from "zod";
import { checkMarks, checkText } from "./checker";
import { getDb } from "./db";
import { bestLines } from "./engineCache";
import { guideBySlug } from "./openingGuides";
import { diagnose, pushText } from "./openingText";
import { describePieces, moveLabel, play, sideName, toMove } from "./position";
import { openingSteps, type OpeningGroup } from "./repertoire";
import { structureOf } from "./structures";
import { askChecked, playerOf } from "./tutor";
import type { Frame, Game } from "./types";

// The tutor's own look at one opening: it compares several of the player's games and says what to do differently.

/** A picture from one of the player's games. */
export type CoachPicture = Frame & { gameId: string };
export type OpeningNote = { diagnosis: string; plan: string; change: string; rule: string; pictures: CoachPicture[]; basedOn: number };

const text = { type: "string" };
const kind = { type: "string", enum: ["good", "danger", "idea"] };
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const SCHEMA = object({
  diagnosis: text, plan: text, change: text, rule: text,
  pictures: { type: "array", items: object({
    game: { type: "integer" }, moves: { type: "integer" }, caption: text,
    arrows: { type: "array", items: object({ from: text, to: text, kind }) }, squares: { type: "array", items: object({ square: text, kind }) },
  }) },
});
const Kind = z.enum(["good", "danger", "idea"]);
const Note = z.object({
  diagnosis: z.string().min(1), plan: z.string().min(1), change: z.string().min(1), rule: z.string().min(1),
  pictures: z.array(z.object({
    game: z.number().int(), moves: z.number().int(), caption: z.string().min(1),
    arrows: z.array(z.object({ from: z.string(), to: z.string(), kind: Kind })), squares: z.array(z.object({ square: z.string(), kind: Kind })),
  })).min(1),
});

const TASK = `The player keeps reaching this opening. Compare the games above the way a strong coach would after looking through a student's file. They know the rules, the basic tactics and general advice such as "develop" or "castle early", so do not give any of that. Talk about what is specific here: the pawn structure, which pieces are good or bad because of it, squares, pawn pushes and their timing, and what this player's moves show they misunderstood. Fields:
- diagnosis: what this player gets wrong or misses in these positions, in at most 65 words. Point to what the games share. If the games share little, say so.
- plan: the plan that fits this structure and how their pieces should be placed to carry it out, in at most 65 words.
- change: the one concrete thing to do differently in the next game, with the moment to do it, in at most 35 words.
- rule: one sentence of at most 14 words to remember. It must be about this structure and must not be generic. No notation.
- pictures: one to three positions from the games that show it. game is the game's number, moves is how many half-moves have been played (between 8 and the last one listed). caption is at most 30 words and says what to see in that position. arrows start on a piece standing there and point to a square it attacks, guards or can move to, at most three. squares: at most four. "danger" is what hurts the player, "good" what helps, "idea" what to notice.
Use at most two moves in notation in each field, and none in captions unless needed.`;

export async function getOpeningNote(playerId: string, slug: string): Promise<OpeningNote | null> {
  const [row] = await (await getDb()).query(`select note from notes where player_id = $1 and theme = $2`, [playerId, `opening:${slug}`]);
  return (row?.note as OpeningNote) ?? null;
}

const words = (t: string) => t.trim().split(/\s+/).length;

export async function explainOpening(playerId: string, group: OpeningGroup, games: Game[]): Promise<OpeningNote> {
  // The games that went worst say most, but one that went well shows the difference.
  const loss = (x: Game) => Math.min(...(x.graph ?? [50]).slice(0, 50));
  const own = group.gameIds.flatMap((id) => games.filter((x) => x.id === id && x.graph)).sort((a, b) => loss(a) - loss(b));
  const chosen = own.length > 4 ? [...own.slice(0, 3), own.at(-1)!] : own;
  const read = chosen.flatMap((x) => { const steps = openingSteps(x); return steps ? [{ game: x, steps }] : []; });
  const fens = new Set<string>();
  const parts: string[] = [];
  for (const [i, { game, steps }] of read.entries()) {
    for (const s of steps) fens.add(s.after);
    const at = Math.min(24, steps.length);
    const fen = steps[at - 1].after;
    const [best] = await bestLines(fen);
    if (best) for (const s of play(fen, best.moves)?.steps ?? []) fens.add(s.fen);
    const chance = (ply: number) => (game.graph?.[ply - 1] === undefined ? null : Math.round(game.graph[ply - 1]));
    parts.push([
      `GAME ${i + 1}: the player is ${sideName(game.side)}, rated ${playerOf(game).elo ?? "unknown"} on ${playerOf(game).site}. Result ${game.result}.`,
      `Moves: ${steps.map((s, ply) => `[${ply + 1}] ${ply % 2 ? s.san : moveLabel(ply, s.san)}`).join(" ")}`,
      `The player's winning chance after half-move ${[10, 16, 20, 24, 30, 36, 42, 50].flatMap((p) => (chance(p) === null ? [] : [`${p}: ${chance(p)}%`])).join(", ")}.`,
      `Position after half-move ${at}. ${describePieces(fen)} Structure: ${structureOf(fen)?.name ?? "no standard name"}.`,
      best ? `Best play from there according to Stockfish, ${sideName(toMove(fen))} to move: ${best.moves.slice(0, 10).join(" ")}.` : "",
    ].filter(Boolean).join("\n"));
  }
  const guide = (group.lessons[0] && guideBySlug(group.lessons[0])?.[group.side].plan) || null;
  const prompt = [
    `Opening: ${group.variation}. The player had ${sideName(group.side)} in ${group.games} games and won ${group.points} of ${group.scored} points.`,
    diagnose(group.course, group), group.push ? pushText(group.push) : "",
    ...group.repeated.slice(0, 3).map((s) => `Repeated mistake: after ${s.path.join(" ")} the player chose ${s.played} in ${s.times} of ${s.faced} games, losing about ${Math.round(s.drop)} points of winning chance each time.`),
    guide ? `The usual plan for this side: ${guide.aim} ${guide.trade}` : "",
    ...parts, TASK,
  ].filter(Boolean).join("\n\n");
  const known = [...fens];
  const note = await askChecked<z.infer<typeof Note>, OpeningNote>("opening", prompt, SCHEMA, Note, (n) => {
    const errors: string[] = [];
    for (const [field, limit, moves] of [["diagnosis", 80, 3], ["plan", 80, 3], ["change", 45, 3], ["rule", 18, 0]] as const) {
      if (words(n[field]) > limit) errors.push(`${field} is too long. Shorten it to the limit in the task.`);
      errors.push(...checkText(n[field], known, { maxMoves: moves }).map((e) => `${field}: ${e}`));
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
    return errors.length ? { errors } : { ok: { diagnosis: n.diagnosis, plan: n.plan, change: n.change, rule: n.rule, pictures: pictures.flatMap((x) => (x ? [x] : [])), basedOn: read.length } };
  });
  await (await getDb()).query(
    `insert into notes (player_id, theme, note) values ($1,$2,$3) on conflict (player_id, theme) do update set note = excluded.note`, [playerId, `opening:${group.slug}`, JSON.stringify(note)]);
  return note;
}
