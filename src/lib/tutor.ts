import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { checkMarks, checkText, knownPositions } from "./checker";
import { finished, stockfish, winChance } from "./engine";
import { env } from "./env";
import { play, toMove } from "./position";
import { CHAT_TASK, describeFacts, describeOutcome, describePath, EXPLAIN_TASK, PATTERN_TASK, SYSTEM } from "./prompts";
import { addUsage, appendChat, getChat, saveExplanation, saveNote, spentThisMonth, type ApiTurn } from "./store";
import { THEMES, type ChatEntry, type EngineLine, type Explanation, type Game, type Moment, type MomentFacts, type Path, type PatternNote, type Player, type Theme } from "./types";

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
const MAX_DEPTH = 6;

export function costOf(model: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number }): number {
  const p = PRICES[model] ?? PRICES["claude-opus-5-6"];
  return (u.input * p.in + u.output * p.out + u.cacheRead * p.read + u.cacheWrite * p.write) / 1e6;
}

const text = { type: "string" };
const kind = { type: "string", enum: ["good", "danger", "idea"] };
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (items: unknown) => ({ type: "array", items });
const marks = { arrows: list(object({ from: text, to: text, kind })), squares: list(object({ square: text, kind })) };

const EXPLAIN_SCHEMA = object({
  mode: { type: "string", enum: ["hint_first", "direct"] }, hint: text, idea: text,
  frames: list(object({ line: { type: "string", enum: ["refutation", "better"] }, moves: { type: "integer" }, ...marks, caption: text })),
  rule: text, question: text,
});
const CHAT_SCHEMA = object({ reply: text, show: { type: "boolean" }, path: list(text), ...marks });
const PATTERN_SCHEMA = object({ insight: text, trigger: text, habit: text, question: text });

const Kind = z.enum(["good", "danger", "idea"]);
const Marks = { arrows: z.array(z.object({ from: z.string(), to: z.string(), kind: Kind })), squares: z.array(z.object({ square: z.string(), kind: Kind })) };
export const Draft = z.object({
  mode: z.enum(["hint_first", "direct"]), hint: z.string(), idea: z.string().min(1),
  frames: z.array(z.object({ line: z.enum(["refutation", "better"]), moves: z.number().int(), ...Marks, caption: z.string().min(1) })).min(1),
  rule: z.string().min(1), question: z.string(),
});
const Reply = z.object({ reply: z.string().min(1), show: z.boolean(), path: z.array(z.string()), ...Marks });
const Note = z.object({ insight: z.string().min(1), trigger: z.string().min(1), habit: z.string().min(1), question: z.string().min(1) });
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

export function checkDraft(draft: z.infer<typeof Draft>, facts: MomentFacts): { explanation: Explanation } | { errors: string[] } {
  const fens = knownPositions(facts);
  const errors: string[] = [];
  if (draft.frames.length < 2 || draft.frames.length > 4) errors.push("Send two to four frames.");
  const frames = draft.frames.map((f, i) => {
    const line = f.line === "refutation" ? [facts.played, ...facts.refutation.moves] : facts.better[0].moves;
    const where = (e: string) => `Frame ${i + 1}: ${e}`;
    if (f.moves < 0 || f.moves > line.length) errors.push(where(`moves must be between 0 and ${line.length} for that line.`));
    const path = line.slice(0, Math.max(0, Math.min(f.moves, line.length)));
    if (f.moves > MAX_DEPTH) errors.push(where(`moves is ${f.moves}. Show a position at most ${MAX_DEPTH} steps in.`));
    if (words(f.caption) > 30) errors.push(where("the caption is too long. Use at most 25 words."));
    errors.push(...[
      ...checkText(f.caption, fens, { maxMoves: 1 }),
      ...checkMarks(f.arrows, f.squares, play(facts.fenBefore, path)!.fen),
    ].map(where));
    return { path, arrows: f.arrows, squares: f.squares, caption: f.caption };
  });
  errors.push(...checkText(draft.idea, fens, { maxMoves: 1 }), ...checkText([draft.hint, draft.question].join("\n"), fens, { maxMoves: 3 }));
  if (words(draft.rule) > 15) errors.push("The rule is too long to remember. Use one sentence of at most 12 words.");
  if (/\b[a-h][1-8]\b/.test(draft.rule)) errors.push("The rule must not name squares or moves.");
  return errors.length ? { errors } : { explanation: { ...draft, frames } };
}

/** Asks until an answer passes its check, telling the tutor what was wrong each time. */
export async function askChecked<S, T>(purpose: string, prompt: string, schema: object, shape: z.ZodType<S>, check: (draft: S) => { ok: T } | { errors: string[] }): Promise<T> {
  const messages: ApiTurn[] = [{ role: "user", content: prompt }];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const message = await ask(purpose, messages, schema);
    if (message.stop_reason === "refusal") break;
    const parsed = shape.safeParse(readJson(message));
    // Unfinished answers must not be replayed, so ask again from the same point.
    if (!parsed.success) continue;
    const result = check(parsed.data);
    if ("ok" in result) return result.ok;
    messages.push({ role: "assistant", content: message.content }, correction(result.errors));
  }
  throw new TutorError("The tutor could not write an explanation that passed the move checker. Try again.");
}

export async function explain(moment: Moment, game: Game): Promise<Explanation> {
  const prompt = `${describeFacts(moment.facts, playerOf(game))}\n\n${EXPLAIN_TASK}`;
  const explanation = await askChecked("explain", prompt, EXPLAIN_SCHEMA, Draft, (draft) => {
    const r = checkDraft(draft, moment.facts);
    return "explanation" in r ? { ok: r.explanation } : r;
  });
  await saveExplanation(moment.id, explanation);
  return explanation;
}

/** Looks at several moments of the same kind and says what connects them. */
export async function explainPattern(player: Player, theme: Theme, moments: { moment: Moment; game: Game }[], total: number): Promise<PatternNote> {
  const body = moments.map(({ moment, game }, i) => `MOMENT ${i + 1}\n${describeFacts(moment.facts, playerOf(game))}`).join("\n\n");
  const fens = moments.flatMap(({ moment }) => knownPositions(moment.facts));
  const prompt = `${body}\n\nThis kind of mistake came up ${total} times in the games that were scanned; these are the most costly.\n\n${PATTERN_TASK}`;
  const note = await askChecked<z.infer<typeof Note>, PatternNote>("pattern", prompt, PATTERN_SCHEMA, Note, (n) => {
    const errors = checkText(Object.values(n).join("\n"), fens, { maxMoves: 0 });
    for (const [field, limit] of [["insight", 45], ["trigger", 24], ["habit", 16]] as const) {
      if (words(n[field]) > limit) errors.push(`${field} is too long. Use at most ${limit} words.`);
    }
    return errors.length ? { errors } : { ok: { ...n, basedOn: moments.length } };
  });
  await saveNote(player.id, theme, note);
  return note;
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
  const { facts } = moment;
  const saved = await getChat(moment.id);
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
    context = `${describeFacts(facts, playerOf(game))}\n\n`;
    if (moment.explanation) {
      const e = moment.explanation;
      context += `You already told the player this.\nIdea: ${e.idea}\nPictures: ${e.frames.map((f) => f.caption).join(" ")}\nRule: ${e.rule}\nYour question to them: ${e.question}\n\n`;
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
    const { reply, show, path, arrows, squares } = parsed.data;
    const target = show ? play(facts.fenBefore, path) : null;
    const errors = checkText(reply, knownPositions(facts, show && target ? [...explored, path] : explored), { maxMoves: 5 });
    if (show && !target) errors.push("path contains an illegal move.");
    if (target) errors.push(...checkMarks(arrows, squares, target.fen));
    fresh.push({ role: "assistant", content: message.content });
    if (errors.length) { fresh.push(correction(errors)); continue; }
    const entries: ChatEntry[] = [
      { role: "player", text: question, board: shownPath.length ? { path: shownPath, arrows: [], squares: [] } : null },
      { role: "tutor", text: reply, board: target ? { path, arrows, squares } : null },
    ];
    await appendChat(moment.id, entries, fresh);
    return entries;
  }
  throw new TutorError("The tutor could not give an answer that passed the move checker. Try asking in another way.");
}
