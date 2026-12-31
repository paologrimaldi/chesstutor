import type { Side } from "./types";

// Names the pawn structure of a position by fixed rules and says how each side plays it. The pieces come and go, but the
// pawns decide the plans, so this is what lets one lesson apply to many games.

export type SidePlan = {
  /** What this side is playing for. */
  aim: string;
  /** Which pieces to keep, trade or fear. */
  pieces: string;
  /** The usual way to go wrong. */
  avoid: string;
  /** Squares the freeing or attacking pawn pushes land on, such as "d5". */
  breaks: string[];
};
export type StructureKey = keyof typeof SHAPES;
export type Structure = { key: StructureKey; name: string; what: string; owner: Side; plans: Record<Side, SidePlan> };

type Shape = { name: string; what: string; owner: SidePlan; other: SidePlan };

// Written as if the owner has White. Squares in braces are flipped when the owner has Black.
const SHAPES = {
  isolani: {
    name: "Isolated queen's pawn",
    what: "One side has a lone pawn on the d-file with no neighbour to guard it. It gives space and open lines now, and is a weakness later.",
    owner: { aim: "Play for activity while the board is full. The pawn supports a knight on {e5} or {c5}, and the push to {d5} opens everything when your pieces are ready.", pieces: "Keep the queens, the light bishop and the knight that can reach {e5}. Each trade brings the ending closer in which the pawn is weak.", avoid: "Defending the pawn passively. If you are only guarding it, you have lost the point of it.", breaks: ["d5"] },
    other: { aim: "Block the pawn first and win it later. A knight on {d5} stops it, attacks from the centre and cannot be chased by a pawn.", pieces: "Trade minor pieces, above all knights. Keep a rook and queen to line up on the d-file once the pawn is fixed.", avoid: "Attacking the pawn before it is blocked. The push to {d5} then comes with full force.", breaks: ["b5", "e5"] },
  },
  hanging: {
    name: "Hanging pawns",
    what: "Two pawns stand side by side on the c-file and d-file with no pawns next to them. Together they control the centre, but neither can guard the other once one moves.",
    owner: { aim: "Keep them side by side and choose the moment for {d5}. Rooks belong behind them on the c-file and d-file.", pieces: "Keep the pieces on. The bishop on the long diagonal comes alive when the pawn reaches {d5}.", avoid: "Pushing the c-pawn without need. It gives up {d5} for good and leaves the d-pawn backward.", breaks: ["d5"] },
    other: { aim: "Force one of them to move, then settle on the square in front of it. A push of your b-pawn or e-pawn asks the question.", pieces: "Trade queens and minor pieces. Your rooks should face the two pawns.", avoid: "Letting them advance together while your king is in the way.", breaks: ["e5", "b5"] },
  },
  carlsbad: {
    name: "Carlsbad structure",
    what: "One side traded the c-pawn, the other the e-pawn. That leaves two pawns against three on the queen's side, and an open file on each wing.",
    owner: { aim: "Send your b-pawn to {b5} with a rook behind it. It is an attack by the smaller group: after the trade on {c6} a weak pawn stays there.", pieces: "Trade dark bishops. Keep a knight that can reach {c5} and both rooks for the b-file and c-file.", avoid: "Attacking the king by habit. Your majority of space is on the other wing.", breaks: ["b5", "e4"] },
    other: { aim: "Put a knight on {e4} and play on the king's side with a rook lift by the e-file. You cannot win the queen's side, only slow it.", pieces: "Trade your light bishop for the attacker on {d3}, usually from {f5}. Keep a knight for {e4} or {c4}.", avoid: "Waiting on the queen's side. Passive defence of {c6} loses slowly.", breaks: ["b5", "c5"] },
  },
  french_chain: {
    name: "French pawn chain",
    what: "White's pawns on d4 and e5 face Black's on e6 and d5. The chain points White to the king's side and Black to the queen's side.",
    owner: { aim: "Hold {d4} with pieces, not only with pawns, and use the space in front of the black king. The push to {f5} is the spearhead.", pieces: "Keep the bishop that aims at {h7}. Black's light bishop is locked in, so do not offer to trade it.", avoid: "Starting an attack while {d4} hangs. Most lost games here begin that way.", breaks: ["f5", "c4"] },
    other: { aim: "Strike at the base with the push to {c5}, then at the head with {f6}. After either trade your pieces get squares.", pieces: "Look for a way to trade the light bishop. Your knights belong on {f5} and {c6}, both looking at {d4}.", avoid: "Closing the queen's side too early. When nothing attacks {d4}, White is free to go for your king.", breaks: ["c5", "f6"] },
  },
  kings_indian: {
    name: "Locked King's Indian centre",
    what: "White's pawns on d5 and e4 are locked against Black's on d6 and e5. Nobody can open the centre, so both sides attack on a wing.",
    owner: { aim: "Push the c-pawn to {c5}, open the c-file and enter on {c7}. Your moves on that side must come with threats.", pieces: "Trade Black's light bishop if you can. A knight on {d3} supports {c5} and guards the king.", avoid: "Spending moves on defence before you need to. You win this race on the other side.", breaks: ["c5", "b4"] },
    other: { aim: "Push the f-pawn, then the g-pawn. The locked centre means your king is not in danger from your own pawn storm.", pieces: "Keep the light bishop, even while it stands at home. It is needed for the breakthrough near {h3}.", avoid: "Trading on {e4} without a reason. That gives White's pieces the {e4} square and ends your attack.", breaks: ["f5", "g4"] },
  },
  benoni: {
    name: "Benoni structure",
    what: "White has a pawn on d5 against black pawns on d6 and c5. White has more space in the centre. Black has the extra pawn on the queen's side and an open e-file.",
    owner: { aim: "Prepare the push to {e5}. If it works, your centre rolls. A knight on {c4} hits {d6} and supports it.", pieces: "Keep a knight for {c4}. Trading queens takes the sting out of your centre.", avoid: "Letting Black's b-pawn run freely. Stop it with your a-pawn first.", breaks: ["e5", "f4"] },
    other: { aim: "Push the b-pawn to {b5} and use the e-file to hold back {e5}. Your majority wins endings.", pieces: "Trade a pair of knights, and your light bishop for a knight that eyes {c4}.", avoid: "Passive waiting. With less space, you need the b-pawn moving.", breaks: ["b5", "f5"] },
  },
  maroczy: {
    name: "Maroczy bind",
    what: "White's pawns on c4 and e4 clamp the d5 square, and White's d-pawn has been traded for Black's c-pawn.",
    owner: { aim: "Keep both freeing pushes under control, {d5} and {b5}, and improve slowly. A knight on {d5} is your trump.", pieces: "Avoid trades, since Black is short of room. Take back on {d5} with the pawn that opens a file towards a weak pawn.", avoid: "Rushing. The bind is worth more than any quick attack.", breaks: ["f4", "b4"] },
    other: { aim: "Prepare the push to {b5}, or {d5} when the pieces allow it. Even giving a pawn for it can be right.", pieces: "Trade knights and the dark bishops: every trade gives you air. Put a knight on {c5}.", avoid: "Shuffling without a plan. The bind squeezes slowly.", breaks: ["b5", "d5", "f5"] },
  },
  sicilian_hole: {
    name: "Sicilian with a hole on d5",
    what: "Black has pawns on d6 and e5, and White has no d-pawn. Black holds the centre, but no black pawn can ever guard d5.",
    owner: { aim: "Get a piece to {d5} that Black cannot trade off. Remove its guards one by one: the knight on {f6} and the light bishop.", pieces: "Trade your dark bishop for the {f6} knight if that leaves a knight against a bad bishop.", avoid: "Jumping to {d5} too early. If you must take back with the e-pawn, the hole is plugged.", breaks: ["f4", "g5"] },
    other: { aim: "Control {d5} with pieces and use the open c-file against {c2} and {c4}. If you can push to {d5} safely, do it.", pieces: "Keep the light bishop and one knight as guards of {d5}. Your dark bishop is the piece to trade.", avoid: "Giving up a guard of {d5} for a pawn or a short attack.", breaks: ["d5", "b5"] },
  },
  open_sicilian: {
    name: "Open Sicilian centre",
    what: "White traded the d-pawn for Black's c-pawn. White has more space and quicker pieces, Black an extra centre pawn and the c-file.",
    owner: { aim: "Use your lead before it fades: push on the king's side, or strike with {e5} when Black's king is still in the centre.", pieces: "Keep the knight on {d4}: it supports jumps and sacrifices on {e6} and {f5}.", avoid: "Playing calmly. In a slow game Black's extra centre pawn is the better asset.", breaks: ["e5", "f5", "g5"] },
    other: { aim: "Put a rook on the c-file and push the b-pawn against the knight on {c3}. When it leaves, {e4} is weak and {d5} becomes possible.", pieces: "Consider giving a rook for the knight on {c3}. It often ruins White's king shelter for good.", avoid: "Delaying your counterplay for one more safe move. Speed decides here.", breaks: ["b5", "d5"] },
  },
  wall: {
    name: "Pawn wall on c6 and e6",
    what: "One side has a pawn on d4 and more room. The other has no weaknesses, and its pawns on c6 and e6 stop everything from landing on d5.",
    owner: { aim: "Use your room. A knight on {e5} and the push to {d5} or {c5} are the ways to make it count.", pieces: "Keep most pieces on: the wall hurts Black only while there are many pieces behind it.", avoid: "Trading into an ending with nothing to attack.", breaks: ["d5", "c5"] },
    other: { aim: "Free yourself with the push to {c5}, or {e5} if it is prepared. After it you are equal at least.", pieces: "Get the light bishop outside the wall or trade it. Trade a pair or two of knights.", avoid: "Being solid forever. Without the freeing push you slowly run out of useful moves.", breaks: ["c5", "e5"] },
  },
  triangle: {
    name: "London triangle",
    what: "White's pawns on c3, d4 and e3 stand against Black's pawn on d5. The centre is firm, and the fight is about the e5 square.",
    owner: { aim: "Either plant a knight on {e5} and support it with the f-pawn, or push to {e4} when your pieces stand behind it.", pieces: "Your light bishop on {d3} is the attacker. Trade it only for a real gain.", avoid: "Completing the setup and then drifting. Pick one of the two plans by move ten.", breaks: ["e4", "f4"] },
    other: { aim: "Win the fight for {e5}. Attack {d4} with the push to {c5}, then prepare {e5} yourself.", pieces: "Trade White's dark bishop and any knight that lands on {e5}.", avoid: "Letting a knight settle on {e5} with your king castled in front of it.", breaks: ["c5", "e5"] },
  },
  qgd_tension: {
    name: "Queen's Gambit tension",
    what: "White's pawns on c4 and d4 press Black's pawn on d5. The side that ends the tension usually does the other a favour.",
    owner: { aim: "Keep the tension while you finish developing. Trade on {d5} when it gives you the minority attack, or push {e4} when it is supported.", pieces: "The pin on the {f6} knight matters, because that knight guards {d5}.", avoid: "Pushing {c5} without need. It lets Black strike back at once with {e5}.", breaks: ["e4", "c5"] },
    other: { aim: "Take on {c4} only after White's light bishop has moved, so that White loses a move. Then hit {d4} with {c5}.", pieces: "Your light bishop is the problem piece. Decide early how it gets out.", avoid: "Sitting behind {c6} and {e6} without preparing a freeing push.", breaks: ["c5", "e5"] },
  },
  slow_e4e5: {
    name: "Slow e4 and e5 centre",
    what: "Pawns on e4 and e5 face each other, and neither d-pawn has gone past its third row. The centre can open at any time.",
    owner: { aim: "Improve first and push to {d4} when it cannot be answered by a trade that frees Black. The knight's route by {d2}, {f1} and {g3} points at {f5}.", pieces: "Keep the light bishop on its long diagonal towards {f7}.", avoid: "Pushing to {d4} before {e4} is guarded.", breaks: ["d4", "f4"] },
    other: { aim: "Match White's build-up and look for the push to {d5}. If you get it in safely, you have solved the opening.", pieces: "Offer to trade the light bishops from {e6}. Your knight can reach {f4} by {g6} or {h5}.", avoid: "Weakening {f5} with the g-pawn once a white knight can go to {g3}.", breaks: ["d5", "f5"] },
  },
  symmetrical: {
    name: "Symmetrical centre with an open e-file",
    what: "Both sides have a pawn on the d-file facing each other, and the e-pawns are gone. Nothing is unbalanced, so small things decide.",
    owner: { aim: "Create an imbalance: a knight on {e5}, or a push to {c4} that accepts a lone pawn in return for activity.", pieces: "Do not let all rooks be traded on the e-file unless you are happy with a draw.", avoid: "Copying your opponent. The first one to use the e-file well is better.", breaks: ["c4"] },
    other: { aim: "Unbalance the game: castle on the other side, or push to {c5} for open lines.", pieces: "Develop the king's knight to {e7} if you want your light bishop on {f5} or your queen on the king's side.", avoid: "Letting White have both the e-file and the {e5} square.", breaks: ["c5"] },
  },
  space_edge: {
    name: "Pawn on e4 against pawn on d6",
    what: "White has a pawn on e4 and Black one on d6, with the other centre pawns gone. White has more room, and Black has a target on e4.",
    owner: { aim: "Guard {e4} well and use {d5} and {f5} for your knights. The push to {e5} opens the game when Black is tied up.", pieces: "Avoid trades. The side with more room wants more pieces on.", avoid: "Pushing {f4} before {e4} is safe.", breaks: ["e5", "f4"] },
    other: { aim: "Pile up on {e4} with rook and knights, and prepare the push to {d5}. It frees everything at once.", pieces: "Trade knights. Put a knight on {c5} or {e5}, where it also watches {e4}.", avoid: "Passive guarding of {d6}. It becomes weak only if you stop making threats.", breaks: ["d5", "c5", "f5"] },
  },
  quiet_sicilian: {
    name: "Quiet Sicilian centre",
    what: "Black has a pawn on c5, and White has e4 but has not pushed the d-pawn to d4. Nobody has claimed the centre yet, so the side that does it well gets the better game.",
    owner: { aim: "Choose between the push to {d4}, usually prepared by {c3}, and a king's side attack with the push to {f4}. Do one of them before Black gets {d5}.", pieces: "A bishop on {c4} hits a wall once Black has a pawn on {e6}. On {g2} or {b5} it often does more.", avoid: "Developing without a pawn plan. If the f-pawn and the d-pawn both stay home, Black simply takes over.", breaks: ["d4", "f4"] },
    other: { aim: "Push to {d5}, supported by the pawn on {e6}. It gains time on a bishop on {c4} and gives you the centre White left empty.", pieces: "Your light bishop belongs on {b7} after the push to {b5}. The knights go to {c6} and {f6}, or {e7} if White threatens to push to {e5}.", avoid: "Setting up slowly with {d6} and {e6} and nothing else. You have earned more than that here.", breaks: ["d5", "b5"] },
  },
  wedge: {
    name: "White pawn wedge on e5",
    what: "White's pawn on e5 faces a black pawn on e6, and Black has no pawn on d5. The wedge takes f6 away from Black's knight and leaves a hole on d6.",
    owner: { aim: "Use the squares the wedge gives you: a knight by {e4} to {d6}, and attacking pieces near the king that no longer has a knight on {f6}.", pieces: "Trade dark bishops. The hole on {d6} is then yours for good.", avoid: "Letting the pawn be traded for nothing. Keep a piece ready to take back on {e5}.", breaks: ["f5", "c4"] },
    other: { aim: "Remove the wedge with the push to {d6} or {f6}, or make it a target with a bishop on {b7} and a knight on {c6}.", pieces: "A knight on {d5} is excellent, because no black pawn blocks the file and few white pawns can chase it.", avoid: "Leaving the d-pawn at home. While it stands on {d7}, your queen's side cannot develop.", breaks: ["d6", "f6", "d5"] },
  },
  full_centre: {
    name: "White's full pawn centre",
    what: "White has pawns on d4 and e4, and Black has not challenged them with a pawn on d5 or e5. White has the space, Black has targets.",
    owner: { aim: "Keep both pawns side by side and guarded. Finish developing, and advance one of them only when it forces something.", pieces: "Knights belong on {c3} and {f3}, and rooks behind the centre pawns.", avoid: "Pushing early because you can. Each advance leaves squares behind it that Black is waiting for.", breaks: ["e5", "d5"] },
    other: { aim: "Hit the centre while White is still developing, with the push to {c5}, {d5} or {e5}. Pick the one your pieces support.", pieces: "Bishops on {g7} or {b7} and a pin on the {f3} knight make {d4} and {e4} hard to hold.", avoid: "Making small waiting moves. If the centre is not challenged by move ten, you are simply worse.", breaks: ["c5", "d5", "e5"] },
  },
  open_centre: {
    name: "Open centre",
    what: "The centre pawns are almost all gone. Lines are open, so quick development, king safety and active rooks count more than pawns.",
    owner: { aim: "Take the open files first and look for squares deep in Black's camp. A move that develops with a threat is worth two.", pieces: "Bishops are stronger than knights here. Keep the pair if you have it.", avoid: "Pawn moves that do not open a line or stop a threat.", breaks: [] },
    other: { aim: "Challenge every open file before White doubles on it, and trade the piece that has got furthest into your side.", pieces: "Bishops are stronger than knights here. Keep the pair if you have it.", avoid: "Leaving the king without a flight square once the files are open.", breaks: [] },
  },
} satisfies Record<string, Shape>;

const flipSquares = (text: string, flip: boolean) => text.replace(/\{([a-h])([1-8])\}/g, (_, f, r) => f + (flip ? 9 - Number(r) : r));
const turn = (p: SidePlan, flip: boolean): SidePlan => ({
  aim: flipSquares(p.aim, flip), pieces: flipSquares(p.pieces, flip), avoid: flipSquares(p.avoid, flip),
  breaks: p.breaks.map((s) => flipSquares(`{${s}}`, flip)),
});

export function describeStructure(key: StructureKey, owner: Side): Structure {
  const s: Shape = SHAPES[key], flip = owner === "black";
  const mine = turn(s.owner, flip), theirs = turn(s.other, flip);
  return { key, name: s.name, what: s.what, owner, plans: owner === "white" ? { white: mine, black: theirs } : { white: theirs, black: mine } };
}

/** Which structure a position has and which side it is named for. Null when no rule fits. */
export function structureOf(fen: string): Structure | null {
  const pawns = { w: new Set<string>(), b: new Set<string>() };
  fen.split(" ")[0].split("/").forEach((row, i) => {
    let file = 0;
    for (const c of row) {
      if (/\d/.test(c)) { file += Number(c); continue; }
      if (c === "P" || c === "p") pawns[c === "P" ? "w" : "b"].add("abcdefgh"[file] + (8 - i));
      file++;
    }
  });
  const w = (...sq: string[]) => sq.every((s) => pawns.w.has(s)), b = (...sq: string[]) => sq.every((s) => pawns.b.has(s));
  const wf = (f: string) => [...pawns.w].some((s) => s[0] === f), bf = (f: string) => [...pawns.b].some((s) => s[0] === f);
  const is = (key: StructureKey, owner: Side = "white") => describeStructure(key, owner);

  if (w("d5", "e4") && b("d6", "e5")) return is("kings_indian");
  if (w("d4", "e5") && b("d5", "e6")) return is("french_chain");
  if (w("d5") && b("d6", "c5") && !bf("e")) return is("benoni");
  if (wf("d") && !wf("c") && !wf("e") && !b("d5")) return is("isolani");
  if (bf("d") && !bf("c") && !bf("e") && !w("d4")) return is("isolani", "black");
  if (w("c4", "d4") && !wf("b") && !wf("e") && !bf("d")) return is("hanging");
  if (b("c5", "d5") && !bf("b") && !bf("e") && !wf("d")) return is("hanging", "black");
  if (w("d4") && b("d5")) {
    if (!wf("c") && wf("e") && bf("c") && !bf("e")) return is("carlsbad");
    if (!bf("c") && bf("e") && wf("c") && !wf("e")) return is("carlsbad", "black");
    if (!wf("e") && !bf("e")) return is("symmetrical");
    if (w("c4") && (b("e6") || b("c6"))) return is("qgd_tension");
    if (w("c3", "e3")) return is("triangle");
  }
  if (w("d4") && !wf("e") && !bf("d") && b("c6", "e6")) return is("wall");
  if (w("e4") && !wf("d")) {
    if (w("c4") && !bf("c") && bf("d")) return is("maroczy");
    if (!bf("c") && b("d6", "e5")) return is("sicilian_hole");
    if (!bf("c") && bf("d")) return is("open_sicilian");
    if (b("d6") && !bf("e")) return is("space_edge");
  }
  if (w("e4") && b("e5") && (w("d3") || w("d2")) && (b("d6") || b("d7"))) return is("slow_e4e5");
  if (w("e4") && (w("d3") || w("d2")) && b("c5") && bf("e") && !b("e5")) return is("quiet_sicilian");
  if (w("e5") && b("e6") && !b("d5")) return is("wedge");
  if (w("d4", "e4") && !b("d5") && !b("e5")) return is("full_centre");
  if ([wf("d"), wf("e"), bf("d"), bf("e")].filter(Boolean).length <= 1) return is("open_centre");
  return null;
}
