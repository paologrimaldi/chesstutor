import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { stopEngines } from "@/lib/engine";
import { addGames, getChat, getGame, getMoment, saveAnalysis, spentThisMonth, upsertPlayer } from "@/lib/store";
import { checkHabits } from "@/lib/style";
import { casesOf, chat, checkAnswer, explain } from "@/lib/tutor";
import type { Game, Moment } from "@/lib/types";

// A stand-in for the Claude API that replays scripted answers. It tests our side of the conversation:
// what we send, what we reject and what we save. It says nothing about how good real answers are.
let server: Server;
let script: any[] = [];
let seen: any[] = [];
let game: Game;
let moment: Moment;
const dir = mkdtempSync(path.join(tmpdir(), "tutor-"));

const say = (value: unknown, stop = "end_turn") => ({ stop_reason: stop, content: [{ type: "text", text: JSON.stringify(value) }] });
const point = (about: string, title: string) => ({ about, title, text: "Your knight and rook work together while Black's queen stands alone.", line: "better", moves: 0, arrows: [], squares: [], routes: [{ stops: ["d5", "e7", "c8"], kind: "good" }], focus: [], labels: [{ square: "e7", text: "both in reach" }] });
const story = (caption: string) => ({
  insights: [point("plan", "Bring the knight in first"), point("decision", "Start from the loose queen")],
  mode: "direct", hint: "Look at the knight.", idea: "One jump hits king and queen.", rule: "Look at every knight check.", question: "What does the knight attack?",
  frames: [{ line: "better", moves: 0, arrows: [], squares: [{ square: "e7", kind: "idea" }], caption: "Find the square." }, { line: "better", moves: 1, arrows: [{ from: "e7", to: "c8", kind: "good" }], squares: [], caption }],
});

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      seen.push(JSON.parse(body));
      const next = script.shift();
      res.writeHead(next ? 200 : 500, { "content-type": "application/json" });
      res.end(JSON.stringify(next ? { id: "msg", type: "message", role: "assistant", model: "x", usage: { input_tokens: 1000, output_tokens: 1000 }, ...next } : { type: "error", error: { type: "api_error", message: "script is empty" } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as any).port}`;
  process.env.ANTHROPIC_API_KEY = "test";
  process.env.CHESS_TUTOR_DATA = dir;
  delete process.env.DATABASE_URL;
  const player = await upsertPlayer({ name: "Ann", chesscom: "ann", lichess: null });
  await addGames(player.id, [{ id: "g", source: "pgn", white: "Ann", black: "Bob", whiteElo: 1300, blackElo: 1300, result: "0-1", playedAt: null, speed: null, opening: null, pgn: "1. e4 e5 *", side: "white" }]);
  const line = (moves: string[], win: number) => ({ moves, win, cp: 0, mate: null });
  const id = `${player.id}-g`;
  await saveAnalysis(id, [50, 50], [{
    ply: 40, side: "white", fenBefore: "2q3k1/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 1", previousMove: null, played: "h3", winBefore: 98, winAfter: 40,
    better: [line(["Ne7+", "Kf8", "Nxc8"], 98)], refutation: line(["Qe8"], 40), opening: null, humanMoves: null, theme: "missed_fork", phase: "endgame", clock: null,
  }]);
  game = (await getGame(id))!;
  moment = (await getMoment(`${id}-40`))!;
});
beforeEach(() => { script = []; seen = []; });
afterAll(() => { stopEngines(); server.close(); rmSync(dir, { recursive: true, force: true }); });

it("sends a wrong claim back and keeps the corrected story", async () => {
  script = [say(story("The bishop on c4 joins in.")), say(story("The knight lands and hits both."))];
  const e = await explain(moment, game);
  expect(e.frames[1]).toMatchObject({ path: ["Ne7+"], caption: "The knight lands and hits both." });
  expect(seen).toHaveLength(2);
  expect(seen[1].messages.at(-1).content).toContain("bishop on c4");
  expect((await getMoment(moment.id))!.explanation).toEqual(e);
  expect(await spentThisMonth()).toBeCloseTo(0.048);
});

it("sends back a plan the piece cannot follow, and gives the tutor the deeper study once", async () => {
  const bad = story("The knight lands and hits both.");
  bad.insights[0].routes[0].stops = ["d5", "d7"];
  script = [say(bad), say(story("The knight lands and hits both."))];
  const e = await explain(moment, game);
  expect(e.insights![0].frame.routes).toHaveLength(1);
  expect(seen[1].messages.at(-1).content).toContain("cannot go from d5 to d7");
  expect(seen[0].messages[0].content).toContain("OPPONENT'S IDEA");
  expect((await getMoment(moment.id))!.study!.best.moves[0]).toBe("Ne7+");
});

it("sends back a rule that is too long to remember", async () => {
  const long = { ...story("The knight lands and hits both."), rule: "Before you make any quiet move at all, look at every knight check and then ask what else it hits, and after that look once more at every rook." };
  script = [say(long), say(story("The knight lands and hits both."))];
  expect((await explain(moment, game)).rule).toBe("Look at every knight check.");
  expect(seen[1].messages.at(-1).content).toContain("too long");
});

it("writes one explanation when it is asked for twice at once, and can write another later", async () => {
  script = [say(story("The knight lands and hits both.")), say(story("The knight hits both."))];
  const [a, b] = await Promise.all([explain(moment, game), explain(moment, game)]);
  expect(a).toEqual(b);
  expect(seen).toHaveLength(1);
  await explain(moment, game);
  expect(seen).toHaveLength(2);
});

it("gives up rather than show a claim that stays wrong", async () => {
  script = [1, 2, 3].map(() => say(story("The bishop on c4 joins in.")));
  await expect(explain(moment, game)).rejects.toThrow("move checker");
});

it("looks up a new line with Stockfish, answers, and remembers the talk", async () => {
  script = [
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "look_at_line", input: { path: ["Nf6+"] } }] },
    say({ reply: "That check loses the knight: a pawn on g7 takes it.", show: true, path: ["Nf6+", "gxf6"], arrows: [], squares: [{ square: "f6", kind: "danger" }] }),
  ];
  const entries = await chat(moment, game, "What about checking on f6?", []);
  expect(seen[1].messages.at(-1).content[0].content).toContain("Stockfish says");
  expect(entries[1].board?.path).toEqual(["Nf6+", "gxf6"]);
  script = [say({ reply: "Yes, exactly.", show: false, path: [], arrows: [], squares: [] })];
  await chat(moment, game, "So the pawn guards it?", []);
  expect(seen[2].messages.slice(0, 3)).toEqual(seen[1].messages);
  expect((await getChat(moment.id)).entries).toHaveLength(4);
});

it("checks a position the player tried on the board", async () => {
  script = [say({ reply: "Trading rooks away gives nothing.", show: false, path: [], arrows: [], squares: [] })];
  await chat(moment, game, "And this?", ["Nb6"]);
  expect(seen[0].messages.at(-1).content).toContain("tried their own moves");
});

it("stops at the monthly limit without calling Claude", async () => {
  process.env.MONTHLY_AI_LIMIT_USD = "0.01";
  await expect(explain(moment, game)).rejects.toThrow("limit");
  expect(seen).toHaveLength(0);
  delete process.env.MONTHLY_AI_LIMIT_USD;
});

it("tests the answer to its question with Stockfish", async () => {
  // Taking the queen after the check wins it; stepping away with the rook lets the queen escape or worse.
  const facts = moment.facts;
  expect(await checkAnswer("Which piece can your knight capture next?", { moves: ["Ne7+", "Kf8", "Nxc8"], kind: "good_move" }, facts)).toEqual([]);
  expect((await checkAnswer("Which pawn can your rook take?", { moves: ["Ne7+", "Kf8", "Nxg6+"], kind: "good_move" }, facts))[0]).toMatch(/illegal/);
  expect((await checkAnswer("Where should the knight go?", { moves: ["Ne7+", "Kf8", "Nf5"], kind: "good_move" }, facts))[0]).toMatch(/Nf5.*mistake.*Nxc8/);
  expect((await checkAnswer("Why does the capture fail?", { moves: ["Ne7+", "Kf8", "Nxc8"], kind: "bad_move" }, facts))[0]).toMatch(/good move/);
  expect(await checkAnswer("Which pawn can your queen capture?", { moves: [], kind: "not_a_move" }, facts)).toHaveLength(1);
  expect(await checkAnswer("Which pawn has no guard?", { moves: [], kind: "not_a_move" }, facts)).toEqual([]);
}, 60_000);

it("rejects habits the games do not show", () => {
  const castles = { castles: { short: 20, long: 5, never: 3 }, trades: { all: 200, started: 102 } };
  expect(checkHabits("Then castle long, which you already do often.", castles)).toHaveLength(1);
  expect(checkHabits("You usually castle short. Castle long only when the centre is closed.", castles)).toEqual([]);
  expect(checkHabits("You start many trades, so look first.", castles)).toHaveLength(1);
  expect(checkHabits("You start many trades, so look first.", { ...castles, trades: { all: 200, started: 140 } })).toEqual([]);
});

it("lists every case of a mistake, and says which ones cross the middle", () => {
  const at = (id: string, ply: number, fenBefore: string, played: string, reply: string, better: string) => ({ ...moment, id, facts: { ...moment.facts, ply, side: "white" as const, fenBefore, played, refutation: { ...moment.facts.refutation, moves: [reply] }, better: [{ ...moment.facts.better[0], moves: [better] }] } });
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const text = casesOf([at("a", 0, start, "Nc3", "d5", "e4"), at("b", 40, moment.facts.fenBefore, "Nc7", "Qxc7", "Ne7+")]);
  expect(text).toMatch(/1\. Nc3 .*own half.*d5.*e4/);
  expect(text).toMatch(/21\. Nc7 .*across the middle/);
  expect(text).toMatch(/1 of the 2 cross the middle/);
});
