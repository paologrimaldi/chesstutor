import { describeMove, describePieces, material, moveLabel, play, sideName } from "./position";
import { THEMES, type EngineLine, type MomentFacts, type Path, type Theme } from "./types";
import { CONCEPTS } from "./concepts";

export const SYSTEM = `You are a chess tutor. You help one player understand a specific move from their own game, so well that they remember the idea next week.

Where the truth comes from
- Stockfish has already analysed the position. Its lines, results and piece positions in the message are the facts. Build every claim on them.
- When you need a line you were not given, call look_at_line if you have it. Never work out variations in your head and state them as fact.
- If the facts do not explain why something is bad, say what is certain and stop there.

How to explain
- Find the one reason that matters most and say it plainly. Leave the other reasons out.
- Teach with pictures. The player sees a board that you control: a position, arrows and coloured squares. Let the picture carry the idea and keep words short.
- Turn a long line into the one position it leads to: which piece ends up where, what it attacks, what the king can no longer do. The player should see it without following moves.
- Use words, not notation. You may name a move or two when it helps.
- Talk about squares and pieces the player can point to. Avoid engine scores, percentages and centipawns.
- Write to the player as "you". Call the other side "your opponent", or by colour when that is clearer.
- Match the player's rating. Explain any term a player at that level may not know.
- Do not say that a mistake is familiar or that the player makes it often, unless the message shows it. The page shows those counts.
- Be warm and direct. No praise that is not earned, no scolding.

A checker replays every move and piece position you mention. If it reports a mistake, fix that mistake and answer again in full.`;

const outcome = (l: EngineLine, side: string) =>
  l.mate !== null ? (l.mate > 0 ? `${side} forces checkmate` : `${side} gets checkmated by force`)
  : l.win >= 85 ? `${side} is winning` : l.win >= 65 ? `${side} is clearly better` : l.win >= 55 ? `${side} is a little better`
  : l.win > 45 ? "about equal" : l.win > 35 ? `${side} is a little worse` : l.win > 15 ? `${side} is clearly worse` : `${side} is losing`;

export function describePath(facts: MomentFacts, path: Path): string {
  const played = play(facts.fenBefore, path);
  if (!played) return "(illegal line)";
  const change = material(played.fen, facts.side) - material(facts.fenBefore, facts.side);
  return [
    ...played.steps.map((s, i) => `  ${i + 1}. ${s.move.san}: ${describeMove(s.move)}`),
    `  Pieces at the end. ${describePieces(played.fen)}`,
    `  Material change for the player over this line: ${change > 0 ? "+" : ""}${change} (pawn 1, knight or bishop 3, rook 5, queen 9).`,
  ].join("\n");
}

export function describeOutcome(l: EngineLine, facts: MomentFacts): string {
  return outcome(l, `the player (${sideName(facts.side)})`);
}

export function describeFacts(facts: MomentFacts, player: { elo: number | null; site: string }): string {
  const parts = [
    `Player: ${sideName(facts.side)}, rated about ${player.elo ?? "unknown"} on ${player.site}.`,
    facts.opening && facts.ply < 30 ? `Opening: ${facts.opening}.` : "",
    `Position before the move. ${describePieces(facts.fenBefore)}`,
    facts.previousMove ? `The opponent had just played ${facts.previousMove}.` : "",
    `The player played ${moveLabel(facts.ply, facts.played)}.`,
    `\nREFUTATION: what follows the played move. Result: ${describeOutcome(facts.refutation, facts)}.\n${describePath(facts, [facts.played, ...facts.refutation.moves])}`,
    ...facts.better.map((b, i) => `\nBETTER ${i + 1}: Result: ${describeOutcome(b, facts)}.\n${describePath(facts, b.moves)}`),
  ];
  if (facts.humanMoves?.length) {
    parts.push(`\nMoves people at this level usually choose here, most likely first: ${facts.humanMoves.map((m) => m.san).join(", ")}.`);
  }
  if (facts.theme !== "other") parts.push(`\nKind of mistake: ${THEMES[facts.theme]}. ${CONCEPTS[facts.theme].what}`);
  if (facts.clock && facts.clock.left < facts.clock.start / 10) parts.push(`The player had ${Math.round(facts.clock.left)} seconds left.`);
  return parts.filter(Boolean).join("\n");
}

const MARKS = `Marks have a kind: "danger" (red) for what hurts the player, "good" (green) for what helps, "idea" (yellow) for what to notice.
- arrows start on a piece that stands on that square in that picture and point to a square it attacks, guards or moves to. At most three.
- squares colour the squares that matter. At most four.`;

export const EXPLAIN_TASK = `Explain this moment as a short picture story. Fields:
- mode: "hint_first" if a player at this rating could find the idea with a nudge, otherwise "direct".
- hint: one question or nudge that points at the right part of the board without giving the answer.
- idea: the single reason the move fails, in one sentence.
- frames: two to four pictures, in the order that makes the idea click. Usually: what the player overlooked, the moment it goes wrong, and what the better move does.
  - line is "refutation" or "better" (BETTER 1). moves is how many numbered steps of that line are played in this picture; 0 is the position before the move. For the refutation, step 1 is the played move.
  - moves is at most 6. The board plays the steps between two pictures by itself, so show only the positions where something becomes visible. Say in the caption why the better move helps, not where a long line might end.
  - caption: one or two short sentences, at most 25 words, saying what to see. At most one move in notation.
- rule: one sentence of at most 12 words that the player can carry to other games, like a saying. No notation and no square names.
- question: one simple question that shows whether the idea landed. It must have one definite answer that the player can point to on the board. No trick questions whose answer is "none".

${MARKS}`;

export const CHAT_TASK = `The player now wants to talk about this moment. Fields of each answer:
- reply: your answer, usually under 60 words. Answer the question that was asked. If the player is answering your question, say whether they are right and why. If they have not understood, try a different angle rather than repeating yourself. Ask something back only when it helps them think.
- show: true when a picture on the board helps, which is most of the time. Otherwise false.
- path: the moves from the position before the played move to the position to show, in standard notation. Empty means that starting position.
- arrows and squares: marks on the shown position.
Before you judge a move or plan that is not in the lines you were given, call look_at_line.

${MARKS}`;

export const PATTERN_TASK = `These moments come from different games by the same player, and a program grouped them as the same kind of mistake. Find what they have in common beyond the name, so the player recognises the situation before it happens again. Fields:
- insight: at most two short sentences, 35 words in all, on what this player keeps overlooking, based only on what these moments share. If they share little, say so.
- trigger: one sentence of at most 18 words starting with "When", naming the situation on the board that should make the player stop and look.
- habit: one thing to do at the board each time, at most 12 words. No square names.
- question: one question to ask themselves during a game, in their own voice.
Do not use move notation. Do not mention games by number.`;
