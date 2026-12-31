import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Chess } from "chess.js";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { playedAt } from "@/lib/book";
import { stopEngines } from "@/lib/engine";
import { bestLines, studySlip } from "@/lib/engineCache";
import { explore, readPath } from "@/lib/explorer";
import { explainOpening, getOpeningNote } from "@/lib/openingCoach";
import { play } from "@/lib/position";
import { buildRepertoire, type OpeningGroup } from "@/lib/repertoire";
import { addGames, listGames, saveAnalysis, upsertPlayer } from "@/lib/store";
import type { Game } from "@/lib/types";

// The stand-in for the Claude API replays scripted answers. It tests what we send and reject, not how good answers are.
let server: Server;
let script: unknown[] = [];
let seen: any[] = [];
let playerId: string, games: Game[], group: OpeningGroup;
const dir = mkdtempSync(path.join(tmpdir(), "openings-"));
const SLOW = "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 h6 Nxf7 Qe7 Nxh8 d5 exd5 Nd4 O-O Bg4";

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      seen.push(JSON.parse(body));
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: "text", text: JSON.stringify(script.shift()) }] }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as any).port}`;
  process.env.ANTHROPIC_API_KEY = "test";
  process.env.CHESS_TUTOR_DATA = dir;
  delete process.env.DATABASE_URL;
  playerId = (await upsertPlayer({ name: "Ann", chesscom: "ann", lichess: null })).id;
  const board = new Chess();
  for (const m of SLOW.split(" ")) board.move(m);
  const pgn = board.pgn();
  await addGames(playerId, ["a", "b"].map((id) => ({ id, source: "pgn" as const, white: "Bob", black: "Ann", whiteElo: 1300, blackElo: 1300, result: "1-0", playedAt: null, speed: null, opening: null, pgn, side: "black" as const })));
  for (const id of ["a", "b"]) await saveAnalysis(`${playerId}-${id}`, SLOW.split(" ").map((_, i) => (i < 7 ? 45 : 15)), []);
  games = await listGames(playerId);
  [group] = buildRepertoire(games, []).groups;
});
beforeEach(() => { script = []; seen = []; });
afterAll(() => { stopEngines(); server.close(); rmSync(dir, { recursive: true, force: true }); });

it("studies a repeated mistake that no scan had saved, and remembers what Stockfish said", async () => {
  const [slip] = group.repeated;
  expect(slip).toMatchObject({ played: "h6", times: 2, drop: 30, momentId: null });
  const facts = (await studySlip(slip, play(slip.fen, ["h6"])!.fen, group.variation))!;
  expect(facts.better[0].moves[0]).toBe("d5");
  expect(facts.refutation.moves[0]).toBe("Nxf7");
  expect(facts.winBefore - facts.winAfter).toBeGreaterThan(10);
  const started = Date.now();
  await bestLines(slip.fen);
  expect(Date.now() - started).toBeLessThan(100);
});

it("sends back a picture that does not match the player's game, and saves the corrected note", async () => {
  const note = (square: string, moves = 8, move = "d5", unless = { game: 0, moves: 0, avoid: "", text: "" }) => ({
    diagnosis: "You attack the knight when it already does its job.", plan: "Block the diagonal with the d-pawn and take the lead in development.",
    change: "When the knight jumps in, answer in the centre.", rule: "Shut the diagonal before you chase the knight.", unless,
    turn: { moment: 1, move, why: "It shuts the diagonal and hits the bishop." },
    pictures: [{ game: 1, moves, caption: "Knight and bishop share one target.", arrows: [{ from: square, to: "f7", kind: "danger" }], squares: [{ square: "f7", kind: "danger" }] }],
  });
  script = [note("h4"), note("g5", 99, "h6", { game: 1, moves: 7, avoid: "d5", text: "The knight on g5 is already loose." }), note("g5")];
  const saved = await explainOpening(playerId, group, games);
  expect(seen).toHaveLength(3);
  expect(seen[0].messages[0].content).toContain("Repeated mistake: after e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 the player chose h6 in 2 of 2 games");
  expect(seen[1].messages.at(-1).content).toContain("empty square");
  expect(seen[2].messages.at(-1).content).toContain("moves must be between 8 and 16");
  expect(seen[0].messages[0].content).toContain("Costly moment 1: at half-move 8 the player chose 4... h6 and lost about 30 points");
  expect(seen[0].messages[0].content).toContain("The player lost.");
  // Only a move that Stockfish listed as better may be taught.
  expect(seen[2].messages.at(-1).content).toContain("move must be one of d5");
  // An exception must hold up too: the d-pawn push is the best move there.
  expect(seen[2].messages.at(-1).content).toContain("Stockfish finds d5 good enough");
  expect(saved.unless).toBeNull();
  expect(seen[0].messages[0].content).toContain("The strongest reply was Nxf7, and the opponent played it");
  expect(saved.pictures).toHaveLength(2);
  expect(saved.pictures[0]).toMatchObject({ caption: "You played h6. Better was d5. It shuts the diagonal and hits the bishop.", arrows: [{ from: "h7", to: "h6", kind: "danger" }, { from: "d7", to: "d5", kind: "good" }] });
  expect(saved.games.map((g) => [g.opponent, g.points])).toEqual([["Bob", 0], ["Bob", 0]]);
  expect(saved.pictures[1].path).toEqual(SLOW.split(" ").slice(0, 8));
  expect(await getOpeningNote(playerId, group.slug)).toEqual(saved);
});

it("keeps an exception that Stockfish confirms, and shows no position twice", async () => {
  const base = { diagnosis: "You attack the knight too soon.", plan: "Block the diagonal first.", change: "Answer in the centre.", rule: "Shut the diagonal first." };
  script = [{ ...base, turn: { moment: 1, move: "d5", why: "It shuts the diagonal." }, unless: { game: 1, moves: 7, avoid: "a6", text: "The knight on g5 already attacks f7." },
    pictures: [1, 2].map((game) => ({ game, moves: 8, caption: "Both games reached this.", arrows: [], squares: [] })) }];
  const saved = await explainOpening(playerId, group, games);
  expect(saved.unless).toMatchObject({ gameId: saved.games[0].id, path: SLOW.split(" ").slice(0, 7) });
  // The turn's own picture, and one of the two that show the same board.
  expect(saved.pictures).toHaveLength(2);
});

it("shows what people play, what the book says and what the player did", () => {
  const at = readPath("e4,c5")!;
  const x = explore(at.path, at.fen, 1, [{ san: "a4", games: 1, points: 1, scored: 1 }]);
  expect(x).toMatchObject({ name: "Sicilian Defense" });
  expect(x.moves[0]).toMatchObject({ san: "Nf3", book: true });
  expect(x.moves[0].games).toBeGreaterThan(1000);
  expect(readPath("e4,e4")).toBeNull();
});

it("has counts for every rating band, and only for legal moves", () => {
  for (const line of [[], ["e4"], ["d4", "d5"], ["e4", "e5", "Nf3"]]) {
    const { fen } = play(new Chess().fen(), line)!, legal = new Chess(fen).moves();
    for (const band of [0, 1, 2, 3]) {
      const played = [...playedAt(fen, band).keys()];
      expect(played.length).toBeGreaterThan(2);
      expect(played.every((m) => legal.includes(m))).toBe(true);
    }
  }
});
