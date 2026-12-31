import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { checkHistory, checkMarks, checkScene, checkText, knownPositions } from "./checker";
import { finished, stockfish, winChance } from "./engine";
import { env } from "./env";
import { moveLabel, play, toMove } from "./position";
import { CHAT_TASK, describeFacts, describeOutcome, describePath, EXPLAIN_TASK, PATTERN_TASK, PORTRAIT_TASK, SYSTEM } from "./prompts";
import { CONCEPTS } from "./concepts";
import { buildReport } from "./patterns";
import { addUsage, appendChat, getChat, getPlayer, listGames, playerMoments, saveExplanation, saveNote, savePortrait, spentThisMonth, type ApiTurn } from "./store";
import { deepen, describeStudy, reality, studied } from "./study";
import { checkHabits, styleFacts, styleOf } from "./style";
import { INSIGHTS, THEMES, type ChatEntry, type EngineLine, type Explanation, type Frame, type Game, type Moment, type MomentFacts, type Path, type PatternNote, type Player, type Portrait, type Study, type Theme } from "./types";

/** Problems the player can do something about. The message is shown as is. */
export class TutorError extends Error {}

// US dollars per million tokens: platform.claude.com/docs/en/about-claude/pricing, read 2026-12-30.
const PRICES: Record<string, { in: number; out: number; read: number; write: number }> = {
  "claude-opus-5-6": { in: 4, out: 20, read: 0.2, write: 5 },
  "claude-sonnet-5-6": { in: 2, out: 10, read: 0.1, write: 2.5 },
};
const MAX_ATTEMPTS = 3;
const MAX_LOOKS = 6;
/** Pictures further into a line than this stop looking like the same game. */
const MAX_DEPTH = 8;
/** Pictures of a plan may look further ahead. */
const MAX_PLAN_DEPTH = 14;

export function costOf(model: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number }): number {
  const p = PRICES[model] ?? PRICES["claude-opus-5-6"];
  return (u.input * p.in + u.output * p.out + u.cacheRead * p.read + u.cacheWrite * p.write) / 1e6;
}

const text = { type: "string" };
const kind = { type: "string", enum: ["good", "danger", "idea"] };
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (items: unknown) => ({ type: "array", items });
const marks = { arrows: list(object({ from: text, to: text, kind })), squares: list(object({ square: text, kind })),
  routes: list(object({ stops: list(text), kind })), focus: list(text), labels: list(object({ square: text, text })) };

const shown = { line: { type: "string", enum: ["refutation", "better"] }, moves: { type: "integer" }, ...marks };
const EXPLAIN_SCHEMA = object({
  mode: { type: "string", enum: ["hint_first", "direct"] }, hint: text, idea: text,
  frames: list(object({ ...shown, caption: text })),
  insights: list(object({ about: { type: "string", enum: Object.keys(INSIGHTS) }, title: text, text, ...shown })),
  rule: text, question: text, answer: object({ moves: list(text), kind: { type: "string", enum: ["good_move", "bad_move", "not_a_move"] } }),
});
const CHAT_SCHEMA = object({ reply: text, show: { type: "boolean" }, path: list(text), ...marks });
const PATTERN_SCHEMA = object({ insight: text, cause: text, trigger: text, habit: text, plan: text, question: text });
const PORTRAIT_SCHEMA = object({ style: text, strength: text, weakness: text, priorities: list(object({ title: text, why: text, how: text, moment: { type: "integer" } })) });

const Kind = z.enum(["good", "danger", "idea"]);
const Marks = { arrows: z.array(z.object({ from: z.string(), to: z.string(), kind: Kind })), squares: z.array(z.object({ square: z.string(), kind: Kind })),
  routes: z.array(z.object({ stops: z.array(z.string()), kind: Kind })).default([]), focus: z.array(z.string()).default([]), labels: z.array(z.object({ square: z.string(), text: z.string() })).default([]) };
const Shown = { line: z.enum(["refutation", "better"]), moves: z.number().int(), ...Marks };
export const Draft = z.object({
  mode: z.enum(["hint_first", "direct"]), hint: z.string(), idea: z.string().min(1),
  frames: z.array(z.object({ ...Shown, caption: z.string().min(1) })).min(1),
  insights: z.array(z.object({ about: z.enum(Object.keys(INSIGHTS) as [keyof typeof INSIGHTS]), title: z.string().min(1), text: z.string().min(1), ...Shown })),
  rule: z.string().min(1), question: z.string(),
  answer: z.object({ moves: z.array(z.string()).max(20), kind: z.enum(["good_move", "bad_move", "not_a_move"]) }).default({ moves: [], kind: "not_a_move" }),
});
const Reply = z.object({ reply: z.string().min(1), show: z.boolean(), path: z.array(z.string()), ...Marks });
const Note = z.object({ insight: z.string().min(1), cause: z.string().min(1), plan: z.string().min(1), trigger: z.string().min(1), habit: z.string().min(1), question: z.string().min(1) });
const Report = z.object({
  style: z.string().min(1), strength: z.string().min(1), weakness: z.string().min(1),
  priorities: z.array(z.object({ title: z.string().min(1), why: z.string().min(1), how: z.string().min(1), moment: z.number().int() })).length(3),
});
const Look = z.object({ path: z.array(z.string()).min(1).max(30) });

const LOOK_TOOL: Anthropic.Tool = {
  name: "look_at_line",
  description: "Play moves from the position before the player's move and ask Stockfish what happens next. Use it for any move or plan that is not in the lines you already have.",
  input_schema: { type: "object", properties: { path: { type: "array", items: { type: "string" }, description: "Moves in standard notation, both sides, starting from the position before the played move." } }, required: ["path"], additionalProperties: false },
  strict: true,
};

export const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY);

async function ask(purpose: string, messages: ApiTurn[], schema: object, tools?: Anthropic.Tool[]): Promise<Anthropic.Message> {
  if (!hasKey()) throw new TutorError("Add your Claude API key to .env.local and restart the app to get explanations.");
  const spent = await spentThisMonth();
  if (spent >= env.monthlyLimit) {
    throw new TutorError(`This month's AI limit of $${env.monthlyLimit} is used up. Raise MONTHLY_AI_LIMIT_USD in .env.local to continue.`);
  }
  let message: Anthropic.Message;
  try {
    message = await new Anthropic().messages.create({
      model: env.model, max_tokens: 16000, system: SYSTEM, messages: messages as Anthropic.MessageParam[],
      cache_control: { type: "ephemeral" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: schema as Record<string, unknown> } },
      ...(tools ? { tools } : {}),
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new TutorError("Claude did not accept the API key. Check ANTHROPIC_API_KEY in .env.local.");
    if (e instanceof Anthropic.PermissionDeniedError) throw new TutorError(`This API key cannot use ${env.model}. Check the key's permissions, or set TUTOR_MODEL.`);
    if (e instanceof Anthropic.RateLimitError) throw new TutorError("Claude is receiving too many requests from this key. Wait a minute and try again.");
    if (e instanceof Anthropic.APIConnectionError) throw new TutorError("Could not reach Claude. Check your internet connection and try again.");
    if (e instanceof Anthropic.APIError) {
      console.error("Claude API error:", e.status, e.message);
      throw new TutorError(/credit balance/i.test(e.message) ? "Your Claude account has no credit left. Add some at platform.claude.com." : `Claude answered with an error (${e.status ?? "unknown"}). Try again.`);
    }
    throw e;
  }
  const u = {
    input: message.usage.input_tokens, output: message.usage.output_tokens,
    cacheRead: message.usage.cache_read_input_tokens ?? 0, cacheWrite: message.usage.cache_creation_input_tokens ?? 0,
  };
  await addUsage({ model: env.model, purpose, ...u, cost: costOf(env.model, u) });
  return message;
}

function readJson(message: Anthropic.Message): unknown {
  if (message.stop_reason !== "end_turn") return undefined;
  const body = message.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
  try { return JSON.parse(body); } catch { return undefined; }
}

const correction = (errors: string[]): ApiTurn => ({
  role: "user", content: `The checker found mistakes. Fix them and send the full answer again.\n${errors.map((e) => `- ${e}`).join("\n")}`,
});

export function playerOf(game: Game) {
  return {
    elo: game.side === "white" ? game.whiteElo : game.blackElo,
    site: game.source === "chesscom" ? "Chess.com" : game.source === "lichess" || game.source === "tutor" ? "Lichess" : "an unknown scale",
  };
}

const words = (t: string) => t.trim().split(/\s+/).length;

type Drawn = Required<Pick<Frame, "arrows" | "squares" | "routes" | "focus" | "labels">>;
const drawing = ({ arrows, squares, routes, focus, labels }: Drawn): Drawn => ({ arrows, squares, routes, focus, labels });
const checkDrawing = (d: Drawn, fen: string, fens: string[]) =>
  [...checkMarks(d.arrows, d.squares, fen), ...checkScene(d, fen), ...checkText(d.labels.map((l) => l.text).join("\n"), fens)];

export function checkDraft(draft: z.infer<typeof Draft>, facts: MomentFacts, study?: Study, happened: string[] = []): { explanation: Explanation } | { errors: string[] } {
  const fens = positionsOf(facts, study);
  const errors: string[] = [];
  if (draft.frames.length < 2 || draft.frames.length > 4) errors.push("Send two to four frames.");
  if (draft.insights.length < 2 || draft.insights.length > 3) errors.push("Send two or three insights.");
  if (!draft.insights.some((i) => i.about === "plan" || i.about === "structure")) errors.push('One insight must be about "plan" or "structure".');
  // A picture may speak of the game only as far as the game really went that way.
  const history = (f: { line: "refutation" | "better"; moves: number }, text: string) => {
    const line = [facts.played, ...facts.refutation.moves];
    const real = f.line === "refutation" && line.slice(0, f.moves).every((m, i) => (i ? happened[i] : facts.played) === m);
    return real ? [] : checkHistory(text);
  };
  const picture = (f: { line: "refutation" | "better"; moves: number } & Drawn, caption: string, deepest: number, where: (e: string) => string) => {
    const line = f.line === "refutation" ? [facts.played, ...facts.refutation.moves] : facts.better[0].moves;
    if (f.moves < 0 || f.moves > line.length) errors.push(where(`moves must be between 0 and ${line.length} for that line.`));
    else if (f.moves > deepest) errors.push(where(`moves is ${f.moves}. Show a position at most ${deepest} steps in.`));
    const path = line.slice(0, Math.max(0, Math.min(f.moves, line.length)));
    errors.push(...checkDrawing(f, play(facts.fenBefore, path)!.fen, fens).map(where));
    return { path, ...drawing(f), caption };
  };
  const frames = draft.frames.map((f, i) => {
    const where = (e: string) => `Frame ${i + 1}: ${e}`;
    if (words(f.caption) > 36) errors.push(where("the caption is too long. Use at most 30 words."));
    errors.push(...[...checkText(f.caption, fens, { maxMoves: 1, side: facts.side }), ...history(f, f.caption)].map(where));
    return picture(f, f.caption, MAX_DEPTH, where);
  });
  const insights = draft.insights.map((n, i) => {
    const where = (e: string) => `Insight ${i + 1}: ${e}`;
    if (words(n.text) > 95) errors.push(where("the text is too long. Use at most 80 words."));
    if (words(n.title) > 11) errors.push(where("the title is too long. Use at most 8 words."));
    errors.push(...checkText(`${n.title}\n${n.text}`, fens, { maxMoves: 3, side: facts.side }).map(where));
    if (n.about !== "habit") errors.push(...history(n, `${n.title}\n${n.text}`).map(where));
    return { about: n.about, title: n.title, text: n.text, frame: picture(n, n.title, MAX_PLAN_DEPTH, where) };
  });
  errors.push(...checkText(draft.idea, fens, { maxMoves: 1, side: facts.side }), ...checkText([draft.hint, draft.question].join("\n"), fens, { maxMoves: 3 }));
  if (/\bin (?:the|your|this) game\b|\bgame line\b/i.test(draft.question)) errors.push(...checkHistory(draft.question));
  if (words(draft.rule) > 24) errors.push("The rule is too long to remember. Use one sentence of at most 20 words.");
  if (/\b[a-h][1-8]\b/.test(draft.rule)) errors.push("The rule must not name squares or moves.");
  const { mode, hint, idea, rule, question } = draft;
  return errors.length ? { errors } : { explanation: { mode, hint, idea, frames, insights, rule, question } };
}

/** A question whose answer is a move must not teach a blunder, so Stockfish plays that move first. */
export async function checkAnswer(question: string, answer: z.infer<typeof Draft>["answer"], facts: MomentFacts): Promise<string[]> {
  const { moves, kind } = answer;
  if (kind === "not_a_move" || !moves.length) {
    return /\b(?:captur\w*|tak(?:e|es|ing)|push(?:es|ing)?|recaptur\w*)\b/i.test(question) || kind !== "not_a_move"
      ? ["The question is about a move, so answer.moves must hold the moves that lead to it, ending with the move that answers it."] : [];
  }
  const before = moves.slice(0, -1), last = moves[moves.length - 1];
  const start = play(facts.fenBefore, before);
  if (!start || !play(facts.fenBefore, moves)) return ["answer.moves contains an illegal move."];
  const [best, after] = await Promise.all([evaluate(facts, before), evaluate(facts, moves)]);
  const lost = (best!.win - after!.win) * (toMove(start.fen) === facts.side ? 1 : -1);
  if (kind === "good_move" && lost >= 10) {
    return [`The question leads the student to ${last}, which is a mistake there: ${[last, ...after!.moves.slice(0, 3)].join(" ")} follows, and ${best!.moves[0]} was the right move. Ask something else.`];
  }
  if (kind === "bad_move" && lost < 10) return [`The question presents ${last} as a mistake, but it is a good move there. Ask something else.`];
  return [];
}

/** Everything the tutor may refer to: the lines it was given, and what the opponent would do if the player passed. */
function positionsOf(facts: MomentFacts, study: Study | undefined, extra: Path[] = []): string[] {
  const threat = study?.threat ? play(study.threat.fen, study.threat.moves)!.steps.map((s) => s.fen) : [];
  return [...knownPositions(facts, extra), ...threat];
}

/** What the player's other games say about this moment: how they tend to play, and earlier mistakes of the same kind. */
async function background(moment: Moment, game: Game): Promise<string> {
  const [games, moments] = await Promise.all([listGames(game.playerId), playerMoments(game.playerId)]);
  const facts = styleFacts(styleOf(games), true);
  const out = facts.length ? [`HOW THIS PLAYER PLAYS, counted over their games:\n${facts.map((f) => `- ${f}`).join("\n")}`] : [];
  const { theme } = moment.facts;
  if (theme !== "other") {
    const same = moments.filter((m) => m.facts.theme === theme && m.id !== moment.id);
    // Fewer than five is a coincidence rather than a habit.
    if (same.length >= 5) {
      out.push(`SAME KIND OF MISTAKE: "${THEMES[theme]}" (nothing narrower than that) came up in ${same.length} other moments of ${games.length} games, for example: ${same.slice(0, 4).map((m) => `${m.facts.played} where ${m.facts.better[0].moves[0]} was better${m.facts.opening ? ` (${m.facts.opening})` : ""}`).join("; ")}.`);
    }
  }
  return out.join("\n\n");
}

/** Asks until an answer passes its check, telling the tutor what was wrong each time. */
type Checked<T> = { ok: T } | { errors: string[] };
export async function askChecked<S, T>(purpose: string, prompt: string, schema: object, shape: z.ZodType<S>, check: (draft: S) => Checked<T> | Promise<Checked<T>>): Promise<T> {
  const messages: ApiTurn[] = [{ role: "user", content: prompt }];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const message = await ask(purpose, messages, schema);
    if (message.stop_reason === "refusal") break;
    const parsed = shape.safeParse(readJson(message));
    // Unfinished answers must not be replayed, so ask again from the same point.
    if (!parsed.success) continue;
    const result = await check(parsed.data);
    if ("ok" in result) return result.ok;
    messages.push({ role: "assistant", content: message.content }, correction(result.errors));
  }
  throw new TutorError("The tutor could not write an explanation that passed the move checker. Try again.");
}

/** Tells the tutor when the opponent let the player off, so that the refutation is not taught as what happened. */
export function secondChance(facts: MomentFacts, game: Pick<Game, "graph">, happened: string[]): string {
  const [after, next] = [game.graph?.[facts.ply], game.graph?.[facts.ply + 1]];
  if (after === undefined || next === undefined || !happened[1] || next - after < 10) return "";
  return `THE OPPONENT MISSED IT: the reply ${happened[1]} gave much of the advantage back, so the refutation was never played. ${next >= 50 ? "The player was fine again after that." : "The player was still worse, but less so."} Say this once.`;
}

const g = globalThis as unknown as { __explaining?: Map<string, Promise<Explanation>> };
const explaining = (g.__explaining ??= new Map());

/** Explains a moment. Asking again while the answer is being written waits for that answer instead of paying for another. */
export function explain(moment: Moment, game: Game): Promise<Explanation> {
  const running = explaining.get(moment.id);
  if (running) return running;
  const work = write(moment, game).finally(() => explaining.delete(moment.id));
  explaining.set(moment.id, work);
  return work;
}

async function write(moment: Moment, game: Game): Promise<Explanation> {
  const [study, about] = await Promise.all([studied(moment), background(moment, game)]);
  const facts = deepen(moment.facts, study);
  const happened = reality(moment.facts, game.pgn);
  const prompt = [describeFacts(facts, playerOf(game)), describeStudy(facts, study, happened), secondChance(moment.facts, game, happened), about, EXPLAIN_TASK].filter(Boolean).join("\n\n");
  const explanation = await askChecked<z.infer<typeof Draft>, Explanation>("explain", prompt, EXPLAIN_SCHEMA, Draft, async (draft) => {
    const r = checkDraft(draft, facts, study, happened);
    const errors = [...("errors" in r ? r.errors : []), ...(await checkAnswer(draft.question, draft.answer, facts))];
    return "explanation" in r && !errors.length ? { ok: r.explanation } : { errors };
  });
  await saveExplanation(moment.id, explanation);
  return explanation;
}

const tooLong = (n: Record<string, unknown>, limits: [string, number][]) =>
  limits.flatMap(([field, limit]) => (words(String(n[field])) > limit * 1.2 ? [`${field} is too long. Use at most ${limit} words.`] : []));

const MAX_CASES = 15;
const byCost = (moments: Moment[]) => [...moments].sort((a, b) => (b.facts.winBefore - b.facts.winAfter) - (a.facts.winBefore - a.facts.winAfter));

/** Every case of one kind of mistake, a line each, so that advice fits most of them and not only the costliest. */
export function casesOf(moments: Moment[]): string {
  const cases = moments.map(({ facts }) => {
    const move = play(facts.fenBefore, [facts.played])!.steps[0].move;
    const rank = Number(move.to[1]);
    return { facts, across: facts.side === "white" ? rank >= 5 : rank <= 4 };
  });
  const lines = cases.slice(0, MAX_CASES).map(({ facts: f, across }) =>
    `  - ${moveLabel(f.ply, f.played)} (${f.phase}, ${across ? "across the middle" : "in their own half"}), best reply ${f.refutation.moves[0] ?? "none"}; ${f.better[0].moves[0]} was better`);
  return `${lines.join("\n")}\n  ${cases.filter((c) => c.across).length} of the ${cases.length} cross the middle of the board.`;
}

/** Looks at several moments of the same kind and says what connects them. */
export async function explainPattern(player: Player, theme: Theme, moments: { moment: Moment; game: Game }[], total: number): Promise<PatternNote> {
  const deep = await Promise.all(moments.map(async ({ moment, game }) => {
    const study = await studied(moment);
    return { facts: deepen(moment.facts, study), study, game, happened: reality(moment.facts, game.pgn) };
  }));
  const body = deep.map(({ facts, study, game, happened }, i) => `MOMENT ${i + 1}\n${describeFacts(facts, playerOf(game))}\n\n${describeStudy(facts, study, happened)}`).join("\n\n");
  const style = styleFacts(styleOf(await listGames(player.id)), true);
  const all = byCost((await playerMoments(player.id)).filter((m) => m.facts.theme === theme));
  const fens = [...deep.flatMap(({ facts, study }) => positionsOf(facts, study)), ...all.slice(0, MAX_CASES).flatMap((m) => knownPositions(m.facts))];
  const prompt = `${body}\n\n${style.length ? `HOW THIS PLAYER PLAYS, counted over their games:\n${style.map((f) => `- ${f}`).join("\n")}\n\n` : ""}The kind of mistake is "${THEMES[theme]}". It came up ${total} times in the games that were scanned; the moments above are the most costly.\nALL CASES, most costly first:\n${casesOf(all)}\n\n${PATTERN_TASK}`;
  const note = await askChecked<z.infer<typeof Note>, PatternNote>("pattern", prompt, PATTERN_SCHEMA, Note, (n) => {
    const errors = [...checkText(Object.values(n).join("\n"), fens, { maxMoves: 0 }), ...tooLong(n, [["insight", 65], ["cause", 40], ["trigger", 25], ["habit", 20], ["plan", 50]])];
    return errors.length ? { errors } : { ok: { ...n, basedOn: moments.length } };
  });
  await saveNote(player.id, theme, note);
  return note;
}

const isStrategic = (t: Theme | "other" | undefined): boolean => Boolean(t && t !== "other" && CONCEPTS[t].area === "Strategy");

/** The coach's report on a player: how they play, what holds them back, and what to do about it. */
export async function portray(playerId: string): Promise<Portrait> {
  const [player, games, moments] = await Promise.all([getPlayer(playerId), listGames(playerId), playerMoments(playerId)]);
  if (!player) throw new TutorError("That player does not exist any more. Reload the page.");
  const style = styleOf(games);
  const facts = styleFacts(style, true);
  const report = buildReport(games, moments);
  if (!facts.length || report.patterns.length < 2) throw new TutorError("There are too few games to describe how you play. Add more games first.");
  const byId = new Map(moments.map((m) => [m.id, m]));
  const gameOf = new Map(games.map((g) => [g.id, g]));
  // Habits of judgement, two moments of each, so that the coach sees what repeats. Tactics fill in only when there are too few of those.
  const deep = report.patterns.filter((p) => isStrategic(p.theme));
  const picks = [...deep.slice(0, 4).flatMap((p) => p.examples.slice(0, 2)), ...report.patterns.filter((p) => !isStrategic(p.theme)).slice(0, deep.length >= 3 ? 0 : 4).map((p) => p.examples[0])].map((id) => byId.get(id)!);
  const table = report.patterns.map((p) => `- ${THEMES[p.theme]}: ${p.count} times in ${p.games} games, cost about ${p.cost.toFixed(1)} points${isStrategic(p.theme) ? " (judgement)" : " (tactics)"}`).join("\n");
  const cases = deep.slice(0, 4).map((p) => `${THEMES[p.theme]}, all cases, most costly first:\n${casesOf(p.examples.map((id) => byId.get(id)!))}`).join("\n");
  const shown = picks.map((m, i) => `MOMENT ${i + 1} (${THEMES[m.facts.theme as Theme]})\n${describeFacts(m.facts, playerOf(gameOf.get(m.gameId)!))}\nWHAT HAPPENED NEXT in the real game: ${reality(m.facts, gameOf.get(m.gameId)!.pgn).join(" ") || "unknown"}.`).join("\n\n");
  const prompt = `HOW THIS PLAYER PLAYS, counted over their games:\n${facts.map((f) => `- ${f}`).join("\n")}\n\nKINDS OF MISTAKES in ${report.games} games, most costly first:\n${table}\n${report.leads.had >= 3 ? `Clearly winning at some point in ${report.leads.had} games, not won in ${report.leads.slipped}.\n` : ""}\n${cases ? `${cases}\n\n` : ""}${shown}\n\n${PORTRAIT_TASK}`;
  const fens = [...picks, ...deep.slice(0, 4).flatMap((p) => p.examples.slice(0, MAX_CASES).map((id) => byId.get(id)!))].flatMap((m) => knownPositions(m.facts));
  const portrait = await askChecked<z.infer<typeof Report>, Portrait>("portrait", prompt, PORTRAIT_SCHEMA, Report, (r) => {
    const all = [r.style, r.strength, r.weakness, ...r.priorities.flatMap((p) => [p.title, p.why, p.how])];
    const errors = [...all.flatMap((t) => checkText(t, fens, { maxMoves: 1 })), ...(all.some((t) => /\bmoments? \d/i.test(t)) ? ["Do not write moment numbers in the text."] : []), ...tooLong(r, [["style", 60], ["strength", 35], ["weakness", 60]]),
      ...r.priorities.flatMap((p) => tooLong(p, [["title", 8], ["why", 45], ["how", 55]]))];
    if (r.priorities.some((p) => /\b[a-h][1-8]\b/.test(p.title))) errors.push("A priority title must fit many games, so it must not name a square.");
    if (r.priorities.some((p) => /\b[a-h][1-8]\b/.test(p.how))) errors.push("The how of a priority must work in many games, so it must not name squares or moves. Name the kind of position instead.");
    if (new Set(r.priorities.map((p) => picks[p.moment - 1]?.facts.theme)).size < Math.min(3, report.patterns.length)) errors.push("Each priority must be about a different kind of mistake.");
    errors.push(...checkHabits(all.join("\n"), style));
    const judged = r.priorities.filter((p) => isStrategic(picks[p.moment - 1]?.facts.theme)).length;
    if (judged < Math.min(3, deep.length)) errors.push(`At least ${Math.min(3, deep.length)} of the priorities must be about a kind of mistake marked (judgement).`);
    if (r.priorities.some((p) => !picks[p.moment - 1])) errors.push(`moment must be a number from 1 to ${picks.length}.`);
    return errors.length ? { errors } : { ok: { ...r, priorities: r.priorities.map((p) => ({ ...p, moment: picks[p.moment - 1].id })), games: report.games } };
  });
  await savePortrait(playerId, portrait);
  return portrait;
}

async function evaluate(facts: MomentFacts, path: Path): Promise<EngineLine | null> {
  const played = play(facts.fenBefore, path);
  if (!played) return null;
  const mine = toMove(played.fen) === facts.side;
  const end = finished(played.fen);
  if (end) return { moves: [], cp: end.cp, mate: null, win: end.mate === 0 ? (mine ? 0 : 100) : 50 };
  const [best] = await stockfish(played.fen, { nodes: 500_000 });
  const sign = mine ? 1 : -1;
  const score = { cp: best.cp === null ? null : sign * best.cp, mate: best.mate === null ? null : sign * best.mate };
  return { moves: best.moves.slice(0, 8), ...score, win: winChance(score) };
}

async function look(facts: MomentFacts, path: Path): Promise<{ text: string; path: Path } | null> {
  const result = await evaluate(facts, path);
  if (!result) return null;
  const full = [...path, ...result.moves];
  const over = finished(play(facts.fenBefore, full)!.fen);
  const verdict = over?.mate === 0 && !result.moves.length ? "the game is over by checkmate" : describeOutcome(result, facts);
  return { path: full, text: `After ${path.join(" ")}, Stockfish says: ${verdict}. Steps after the given moves are the best play for both sides.\n${describePath(facts, full)}` };
}

const startsWith = (line: Path, path: Path) => path.every((m, i) => line[i] === m);

export async function chat(moment: Moment, game: Game, question: string, shownPath: Path): Promise<ChatEntry[]> {
  const [study, saved] = await Promise.all([studied(moment), getChat(moment.id)]);
  const facts = deepen(moment.facts, study);
  const fresh: ApiTurn[] = [];
  const explored: Path[] = saved.entries.flatMap((e) => (e.board ? [e.board.path] : []));
  // Lines looked up earlier in this conversation stay valid evidence.
  for (const turn of saved.api) {
    if (turn.role === "assistant" && Array.isArray(turn.content)) {
      for (const b of turn.content) if (b.type === "tool_use") { const p = Look.safeParse(b.input); if (p.success) explored.push(p.data.path); }
    }
  }

  let context = "";
  if (!saved.api.length) {
    const about = await background(moment, game);
    context = `${describeFacts(facts, playerOf(game))}\n\n${describeStudy(facts, study, reality(moment.facts, game.pgn))}\n\n${about ? `${about}\n\n` : ""}`;
    if (moment.explanation) {
      const e = moment.explanation;
      context += `You already told the player this.\nIdea: ${e.idea}\nPictures: ${e.frames.map((f) => f.caption).join(" ")}\n${(e.insights ?? []).map((n) => `${n.title}: ${n.text}\n`).join("")}Rule: ${e.rule}\nYour question to them: ${e.question}\n\n`;
    }
    context += `${CHAT_TASK}\n\n`;
  }
  const known = [[facts.played, ...facts.refutation.moves], ...facts.better.map((b) => b.moves)];
  if (shownPath.length) {
    if (known.some((l) => startsWith(l, shownPath))) context += `On the board the player is looking at the position after: ${shownPath.join(" ")}.\n`;
    else {
      const seen = await look(facts, shownPath);
      if (!seen) throw new TutorError("That position could not be read. Reset the board and try again.");
      explored.push(seen.path);
      context += `The player tried their own moves on the board and is asking about that position.\n${seen.text}\n\n`;
    }
  }
  fresh.push({ role: "user", content: `${context}The player says: ${question}` });

  let looks = 0;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS;) {
    const message = await ask("chat", [...saved.api, ...fresh], CHAT_SCHEMA, [LOOK_TOOL]);
    if (message.stop_reason === "refusal") break;
    if (message.stop_reason === "tool_use") {
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const b of message.content) {
        if (b.type !== "tool_use") continue;
        const input = Look.safeParse(b.input);
        let content = "Those moves are not legal from that position. Check the order and the notation.";
        let ok = false;
        if (++looks > MAX_LOOKS) content = "No more lookups for this question. Answer with what you have.";
        else if (input.success) {
          const seen = await look(facts, input.data.path);
          if (seen) { content = seen.text; explored.push(seen.path); ok = true; }
        }
        results.push({ type: "tool_result", tool_use_id: b.id, content, ...(ok ? {} : { is_error: true }) });
      }
      fresh.push({ role: "assistant", content: message.content }, { role: "user", content: results });
      if (looks > MAX_LOOKS + 3) break;
      continue;
    }
    attempt++;
    const parsed = Reply.safeParse(readJson(message));
    if (!parsed.success) continue;
    const { reply, show, path } = parsed.data;
    const target = show ? play(facts.fenBefore, path) : null;
    const fens = [...positionsOf(facts, study, show && target ? [...explored, path] : explored), ...knownPositions(moment.facts)];
    const errors = checkText(reply, fens, { maxMoves: 5, side: facts.side });
    if (show && !target) errors.push("path contains an illegal move.");
    if (target) errors.push(...checkDrawing(parsed.data, target.fen, fens));
    fresh.push({ role: "assistant", content: message.content });
    if (errors.length) { fresh.push(correction(errors)); continue; }
    const entries: ChatEntry[] = [
      { role: "player", text: question, board: shownPath.length ? { path: shownPath, arrows: [], squares: [] } : null },
      { role: "tutor", text: reply, board: target ? { path, ...drawing(parsed.data) } : null },
    ];
    await appendChat(moment.id, entries, fresh);
    return entries;
  }
  throw new TutorError("The tutor could not give an answer that passed the move checker. Try asking in another way.");
}
