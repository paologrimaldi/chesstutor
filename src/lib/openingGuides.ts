import { PLANS } from "./openingPlans";
import { slugOf } from "./names";
import type { Frame, Side } from "./types";

// Hand-written opening lessons, told once for each side. test/openings.test.ts checks every one: the moves are legal,
// arrows start on pieces, words match the board, and Stockfish agrees that each plan is sound and each mistake costly.

/** `frames` and `rule` are about the first moves, `plan` about the middlegame they lead to. */
type Told = { frames: Frame[]; rule: string; plan: { aim: string; frames: Frame[]; trade: string; breaks: string[] } };
export type Guide = {
  slug: string; name: string;
  /** Names in the opening book that this lesson covers: the start of the full name. */
  covers: string[];
  idea: string; line: string[];
  white: Told; black: Told;
  /** A mistake that is common in this opening. `who` is the side that makes it, and `move` is its place in the last picture's moves. */
  trap?: { who: Side; title: string; frames: Frame[]; move: number };
};

type Kind = "good" | "danger" | "idea";
const p = (moves: string) => (moves ? moves.split(" ") : []);
/** "c4f7" is an arrow in yellow; "+c4f7" is green and "!c4f7" is red. The same marks work for squares. */
const mark = (s: string): [Kind, string] => (s[0] === "+" ? ["good", s.slice(1)] : s[0] === "!" ? ["danger", s.slice(1)] : ["idea", s]);
const f = (moves: string, marks: string, caption: string): Frame => {
  const all = p(marks).map(mark);
  return {
    path: p(moves), caption,
    arrows: all.filter(([, m]) => m.length === 4).map(([kind, m]) => ({ from: m.slice(0, 2), to: m.slice(2), kind })),
    squares: all.filter(([, m]) => m.length === 2).map(([kind, square]) => ({ square, kind })),
  };
};
const guide = (name: string, covers: string[], idea: string, line: string, white: Omit<Told, "plan">, black: Omit<Told, "plan">, trap?: Guide["trap"]): Guide => {
  const slug = slugOf(name);
  const plan = (side: Side) => { const { shots, ...rest } = PLANS[slug][side]; return { ...rest, frames: shots.map((s) => f(...s)) }; };
  return { slug, name, covers, idea, line: p(line), white: { ...white, plan: plan("white") }, black: { ...black, plan: plan("black") }, trap };
};

const IT = "e4 e5 Nf3 Nc6 Bc4", RL = "e4 e5 Nf3 Nc6 Bb5", SC = "e4 e5 Nf3 Nc6 d4 exd4 Nxd4", SI = "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3";
const FR = "e4 e6 d4 d5", CK = "e4 c6 d4 d5", SD = "e4 d5 exd5 Qxd5 Nc3", QD = "d4 d5 c4 e6 Nc3 Nf6", QA = "d4 d5 c4 dxc4", SL = "d4 d5 c4 c6";
const LO = "d4 d5 Bf4 Nf6 e3 c5 c3", KI = "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6", EN = "c4 e5 Nc3 Nf6 Nf3 Nc6 g3", VI = "e4 e5 Nc3 Nf6 f4", KG = "e4 e5 f4 exf4 Nf3";
const PE = "e4 e5 Nf3 Nf6", PH = "e4 e5 Nf3 d6 d4", PI = "e4 d6 d4 Nf6 Nc3 g6", FK = "e4 e5 Nf3 Nc6 Nc3 Nf6", QH = "e4 e5 Qh5";

export const GUIDES: Guide[] = [
  guide("Italian Game", ["Italian Game"], "White points a bishop at f7, the weakest spot next to Black's king, and castles fast.", IT,
    { rule: "Castle first, then push in the centre.", frames: [
      f(IT, "c4f7 !f7", "Your bishop looks at f7. Only the king guards that pawn."),
      f(`${IT} Bc5 c3`, "c3d4 d4", "This small pawn step gets ready to put a second pawn in the centre."),
      f(`${IT} Bc5 c3 Nf6 d3 d6 O-O`, "+g1 +c4 +f3", "Your king is safe and your pieces are out. Now you can build up in peace."),
    ] },
    { rule: "Two attackers on f7? Block the bishop with your d-pawn.", frames: [
      f(`${IT} Nf6`, "+f6e4", "Bring a knight out and hit the e4 pawn. White has to spend time guarding it."),
      f(`${IT} Nf6 Ng5`, "!g5f7 !c4f7", "This is the jump to fear: two pieces now aim at f7."),
      f(`${IT} Nf6 Ng5 d5`, "+d5c4 +d5", "Step in the way. Your pawn shuts the bishop's diagonal and attacks it."),
    ] },
    { who: "black", title: "Ignoring the knight jump", move: 7, frames: [
      f(`${IT} Nf6 Ng5`, "!g5f7 !c4f7", "Knight and bishop both aim at f7."),
      f(`${IT} Nf6 Ng5 h6`, "!h6", "Attacking the knight looks natural, but it is one move too slow."),
      f(`${IT} Nf6 Ng5 h6 Nxf7`, "!f7d8 !f7h8", "The knight hits queen and rook together, and the bishop guards it from the king."),
    ] }),
  guide("Ruy Lopez", ["Ruy Lopez"], "White leans on the knight that guards e5, then builds a strong centre slowly.", RL,
    { rule: "Keep the pressure. You do not have to cash it in at once.", frames: [
      f(RL, "b5c6 c6e5", "Your bishop presses the knight, and that knight guards the e5 pawn."),
      f(`${RL} a6 Ba4 Nf6 O-O`, "+g1", "Step back and castle. Your bishop still looks at the knight."),
      f(`${RL} a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3`, "+e1e4 c3d4", "The rook guards e4 and the c-pawn gets ready for a big centre."),
    ] },
    { rule: "Push the bishop back before it takes your guard away.", frames: [
      f(`${RL} a6`, "+a6b5", "Ask the bishop at once: trade, or step back?"),
      f(`${RL} a6 Ba4 Nf6`, "+f6e4", "Then bring your knight out with an attack on e4."),
      f(`${RL} a6 Ba4 Nf6 O-O Be7 Re1 b5`, "+b5a4", "When e5 really is in danger, chase the bishop away for good."),
    ] }),
  guide("Scotch Game", ["Scotch Game"], "White opens the centre on move three, so both sides get active pieces early.", SC,
    { rule: "Open the centre only if you can keep your pieces moving.", frames: [
      f("e4 e5 Nf3 Nc6 d4", "d4e5 d4", "You hit the centre at once instead of preparing it."),
      f(SC, "+d4", "Your knight stands proudly in the middle, but it needs looking after."),
      f(`${SC} Nf6 Nxc6 bxc6 e5`, "+e5f6", "Trade, then push. The pawn chases the knight and wins you space."),
    ] },
    { rule: "Attack the central knight while you bring pieces out.", frames: [
      f(`${SC} Bc5`, "+c5d4 +c6d4", "Two of your pieces hit the central knight. White must react."),
      f(`${SC} Nf6`, "+f6e4", "The other good way: bring out a knight and attack e4."),
    ] }),
  guide("Four Knights Game", ["Four Knights Game", "Three Knights Opening"], "Both sides bring out both knights first. It is solid, but it hides a famous trick.", FK,
    { rule: "Look for the centre fork before you bring your bishop to c4.", frames: [
      f(FK, "c3e4 f3e5", "Your knights guard e4 and attack e5. Everything is balanced."),
      f(`${FK} Bb5`, "+b5c6", "This is the safe square for the bishop. It leans on the knight that guards e5."),
      f(`${FK} Bb5 Bb4 O-O O-O d3`, "+e4 +g1", "King safe, centre guarded. Next, bring out the last bishop."),
    ] },
    { rule: "A piece on c4 and a pawn on e4 invite the fork trick.", frames: [
      f(`${FK} Bc4`, "c4 e4", "White's bishop and pawn stand on one row, with a gap between them."),
      f(`${FK} Bc4 Nxe4`, "+e4", "Take the pawn! It looks like you give up a knight."),
      f(`${FK} Bc4 Nxe4 Nxe4 d5`, "+d5c4 +d5e4", "Your pawn hits bishop and knight at once. You win a piece back with a good game."),
    ] }),
  guide("Sicilian Defense", ["Sicilian Defense"], "Black trades a side pawn for a centre pawn. White gets faster pieces and attacks.", SI,
    { rule: "You are ahead in pieces out. Attack before Black catches up.", frames: [
      f("e4 c5 Nf3 d6 d4", "d4c5 d4", "Open the game. You give a centre pawn to get your pieces out faster."),
      f(SI, "+c3 +d4", "Both your knights are active while most black pieces still sleep."),
      f(`${SI} a6 Be3 e5 Nb3 Be6 f3`, "+f3e4 d1d2", "Guard e4 firmly. Then the queen steps up and you can castle on the long side."),
    ] },
    { rule: "The open c-file is yours. Put a rook on it.", frames: [
      f("e4 c5", "+c5d4", "Your side pawn watches d4. If White pushes there, you trade it for a centre pawn."),
      f("e4 c5 Nf3 d6 d4 cxd4 Nxd4", "+d6 +e7", "You now have two centre pawns, and White has only one. That counts later."),
      f(`${SI} a6`, "+a6b5", "This quiet step keeps white pieces off b5 and prepares your own play on that side."),
    ] }),
  guide("French Defense", ["French Defense"], "Black builds a wall on light squares and then hits White's centre from the side.", FR,
    { rule: "Hold d4 and your space gives you the attack.", frames: [
      f(`${FR} e5`, "+e5f6 +e5d6", "Push past. Your pawn takes good squares from the black pieces."),
      f(`${FR} e5 c5 c3`, "+c3d4", "Black hits the bottom of your pawn chain. Hold it with another pawn."),
      f(`${FR} e5 c5 c3 Nc6 Nf3`, "+f3d4 !c6d4 !c5d4", "Count attackers and guards on d4. If it holds, you stand well."),
    ] },
    { rule: "Attack a pawn chain at its base.", frames: [
      f(`${FR} e5 c5`, "+c5d4", "Hit the bottom of the pawn chain at once. Do not wait."),
      f(`${FR} e5 c5 c3 Nc6 Nf3 Qb6`, "+c5d4 +c6d4 +b6b2", "Pile up on d4. Your queen also looks at the b2 pawn."),
      f(FR, "!c8", "Remember your problem piece: this bishop sits behind its own pawns. Look for ways to trade it."),
    ] }),
  guide("Caro-Kann Defense", ["Caro-Kann Defense"], "Black challenges the centre like in the French, but lets the light bishop out first.", CK,
    { rule: "Use your space calmly. Bring everyone out before you attack.", frames: [
      f(CK, "!d5e4", "Black attacks your centre pawn. You must decide: push, trade or guard."),
      f(`${CK} e5`, "+e5f6", "Pushing gains space and keeps the black knight from its best square."),
      f(`${CK} e5 Bf5 Nf3 e6 Be2`, "+f3 +e2", "Simple moves are enough here. Castle next, with more room than Black."),
    ] },
    { rule: "Bishop out first, then close the door with the e-pawn.", frames: [
      f(CK, "+d5e4", "Hit the centre. If White takes, you take back with a pawn."),
      f(`${CK} e5 Bf5`, "+f5", "Get this bishop out now. Once your e-pawn moves, it would be locked in."),
      f(`${CK} e5 Bf5 Nf3 e6 Be2 c5`, "+c5d4", "Now strike at the bottom of White's chain. This is how you free your game."),
    ] }),
  guide("Scandinavian Defense", ["Scandinavian Defense"], "Black opens the centre on move one. White gains time by chasing the queen.", SD,
    { rule: "Every time the queen runs, bring out another piece.", frames: [
      f(SD, "+c3d5", "Bring out a knight and attack the queen. You gain a move for free."),
      f(`${SD} Qa5 d4 Nf6 Nf3`, "+d4 +c3 +f3", "Take the centre while the queen looks for a home. You are ahead."),
      f(`${SD} Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 O-O`, "+g1 +c4f7", "Castle, and then use your lead before Black castles too."),
    ] },
    { rule: "Your queen has moved twice. Now everyone else must move.", frames: [
      f(`${SD} Qa5`, "+a5", "The queen is safe here, and the knight on c3 stands in her sight."),
      f(`${SD} Qa5 d4 Nf6 Nf3 c6`, "+a5c7", "This pawn step gives your queen a way home and holds the centre."),
      f(`${SD} Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5`, "+f5", "Bishop out before the e-pawn moves. Then castle quickly."),
    ] }),
  guide("Queen's Gambit Declined", ["Queen's Gambit Declined", "Tarrasch Defense"], "White offers a side pawn to pull Black off the centre. Black says no and holds d5.", QD,
    { rule: "Press d5 with everything you have.", frames: [
      f("d4 d5 c4", "+c4d5", "You offer a side pawn to pull the centre pawn away."),
      f(`${QD} Bg5`, "+g5f6 f6d5", "The knight guards d5, so pin it against the queen."),
      f(`${QD} Bg5 Be7 e3 O-O Nf3`, "+f1d3 +c3d5", "Bring out the last pieces behind a firm centre. Castle next."),
    ] },
    { rule: "Free your game with the c-pawn, never lock it in.", frames: [
      f("d4 d5 c4 e6", "+e6d5", "Hold the centre with a second pawn. If White takes, you take back."),
      f(`${QD} Bg5 Be7`, "+e7f6", "Answer the pin calmly. Your bishop steps behind the knight."),
      f(`${QD} Bg5 Be7 e3 O-O Nf3 Nbd7`, "+c7c5 d7c5", "King safe first. Then the c-pawn pushes and your pieces breathe."),
    ] }),
  guide("Queen's Gambit Accepted", ["Queen's Gambit Accepted"], "Black takes the side pawn, gives it back, and uses the time to bring pieces out.", QA,
    { rule: "Do not chase the pawn in panic. It comes back.", frames: [
      f(QA, "c4", "Black took the pawn, but it is hard to keep."),
      f(`${QA} e3`, "+f1c4", "Open the bishop's path. It now attacks the pawn on c4."),
      f(`${QA} Nf3 Nf6 e3 e6 Bxc4`, "+c4 +d4", "Pawn back, and you have the better centre. Castle next."),
    ] },
    { rule: "Give the pawn back and hit d4.", frames: [
      f(`${QA} Nf3 Nf6`, "+f6d5 +f6e4", "Forget the extra pawn. Your knight takes control of the centre."),
      f(`${QA} Nf3 Nf6 e3 e6 Bxc4 c5`, "+c5d4", "While White wins the pawn back, you strike at the centre."),
    ] },
    { who: "black", title: "Holding on to the pawn", move: 5, frames: [
      f(`${QA} e3 b5`, "!b5c4", "It is tempting to guard the extra pawn."),
      f(`${QA} e3 b5 a4 c6 axb5 cxb5`, "!b5 a8", "White chips away, and the long diagonal to your rook falls open."),
      f(`${QA} e3 b5 a4 c6 axb5 cxb5 Qf3`, "!f3a8", "The queen looks straight at the rook. Something big will be lost."),
    ] }),
  guide("Slav Defense", ["Slav Defense", "Semi-Slav Defense"], "Black guards d5 with the c-pawn and keeps the light bishop's path open.", SL,
    { rule: "Bring both knights out and watch the c4 pawn.", frames: [
      f(SL, "c4d5 c6d5", "Black holds d5 with a pawn and does not lock in the bishop."),
      f(`${SL} Nf3 Nf6 Nc3`, "+c3d5 +f3", "Knights first. One of them adds pressure on d5."),
      f(`${SL} Nf3 Nf6 Nc3 dxc4 a4`, "+a4b5 c4", "If Black takes, stop the pawn from being guarded. You will win it back."),
    ] },
    { rule: "Get the light bishop out before you play the e-pawn.", frames: [
      f(SL, "+c6d5 c8f5", "A pawn guards the centre and your bishop still has its path."),
      f(`${SL} Nf3 Nf6 Nc3 dxc4 a4 Bf5`, "+f5", "Take the pawn, and use the time to put your bishop on a great square."),
      f(`${SL} Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4`, "+b4c3 +f5", "White has the pawn back, but both your bishops are active. Castle next."),
    ] }),
  guide("London System", ["Queen's Pawn Game: London System", "Queen's Pawn Game: Accelerated London System", "Indian Defense: London System", "London System", "Queen's Pawn Game"], "White builds the same safe setup against almost anything: bishop out, then a pawn triangle.", LO,
    { rule: "Bishop out before the e-pawn, then jump into e5.", frames: [
      f("d4 d5 Bf4", "+f4", "The bishop leaves home first. After the e-pawn moves, this door would be shut."),
      f(LO, "+c3 +d4 +e3", "Your three pawns make a triangle. It is very hard to break."),
      f(`${LO} Nc6 Nd2 e6 Ngf3 Bd6 Bg3`, "+f3e5 +f4", "Keep the bishop, then plan a knight jump to e5 and an attack on the king."),
    ] },
    { rule: "Hit d4 early and look at the pawn on b2.", frames: [
      f("d4 d5 Bf4 Nf6 e3 c5", "+c5d4", "Do not let White build for free. Hit the centre at once."),
      f(`${LO} Qb6`, "+b6b2", "The white bishop left home, so nobody guards b2. Your queen attacks it."),
      f(`${LO} Nc6 Nd2 e6 Ngf3 Bd6`, "+d6f4", "Offer to trade White's best bishop. Much of the attack goes with it."),
    ] }),
  guide("King's Indian Defense", ["King's Indian Defense"], "Black lets White build a big centre, castles, and then hits it hard.", KI,
    { rule: "You own the centre and the queen's side. Push there.", frames: [
      f(KI, "+c4 +d4 +e4", "You have three pawns in the centre. Now keep them guarded."),
      f(`${KI} Nf3 O-O Be2`, "+f3d4 +e2", "Pieces out and castle. Do not rush forward yet."),
      f(`${KI} Nf3 O-O Be2 e5 O-O Nc6 d5`, "+d5c6 c4c5", "Close the centre and gain time on the knight. Then open the queen's side."),
    ] },
    { rule: "Castle first, strike second, then storm the king's side.", frames: [
      f(`${KI} Nf3 O-O`, "+g8 +g7", "White has the centre, but your king is safe already."),
      f(`${KI} Nf3 O-O Be2 e5`, "+e5d4", "Now strike. The bishop on g7 supports this push from far away."),
      f(`${KI} Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7`, "+f7f5", "The centre is closed. Move your knight out of the way and push the f-pawn at White's king."),
    ] }),
  guide("English Opening", ["English Opening"], "White controls d5 from the side and aims a bishop along the long diagonal.", EN,
    { rule: "Everything points at d5: pawn, knight and bishop.", frames: [
      f("c4 e5", "+c4d5", "Your side pawn keeps black pieces off d5."),
      f(EN, "+c3d5 g3", "Knights out, and the g-pawn makes room for the bishop."),
      f(`${EN} d5 cxd5 Nxd5 Bg2`, "+c3d5 g2", "Your knight hits d5 now. When the other knight moves away, the bishop on g2 joins in."),
    ] },
    { rule: "Take the space White leaves you in the centre.", frames: [
      f("c4 e5", "+e5d4 +e5", "White left the centre open, so put a pawn there."),
      f(`${EN} d5`, "+d5c4 +f6d5", "Open the game while White is still getting ready."),
      f(`${EN} d5 cxd5 Nxd5 Bg2 Nb6`, "+b6", "Step back to safety. You keep more room in the centre."),
    ] }),
  guide("Vienna Game", ["Vienna Game"], "White guards e4 with a knight first, so the f-pawn is free to attack.", VI,
    { rule: "Guard e4 first. Then the f-pawn can go.", frames: [
      f("e4 e5 Nc3", "+c3e4", "The knight guards e4 and leaves your f-pawn free to move."),
      f(VI, "+f4e5", "Now attack e5 and open a road for your rook."),
      f(`${VI} d5 fxe5 Nxe4 Nf3`, "+f3 e5", "Do not grab more. Bring pieces out behind your strong e5 pawn."),
    ] },
    { rule: "When White attacks on the side, hit back in the centre.", frames: [
      f(VI, "!f4e5", "White attacks e5 from the side. If you take on f4, the e-pawn chases your knight all the way home."),
      f(`${VI} d5`, "+d5e4", "Answer in the centre instead. You attack e4 and free your bishop."),
      f(`${VI} d5 fxe5 Nxe4`, "+e4", "Your knight lands in the middle and White's king has no shelter yet."),
    ] }),
  guide("King's Gambit", ["King's Gambit"], "White gives a pawn on move two to open the f-file and rule the centre.", KG,
    { rule: "You gave a pawn for speed. Every move must bring a piece out.", frames: [
      f("e4 e5 f4", "+f4e5", "You offer a pawn to pull Black's pawn out of the centre."),
      f(KG, "+f3h4 h4", "First stop the queen check on h4. Your knight guards that square."),
      f(`${KG} d5 exd5 Nf6 Bc4`, "+c4d5 f1", "Next castle, and your rook wakes up on the open f-file."),
    ] },
    { rule: "Take the pawn, then give one back to free your pieces.", frames: [
      f("e4 e5 f4 exf4", "+f4 !e1", "Take it. White's king has lost part of its cover."),
      f(`${KG} d5`, "+d5e4", "Hit back in the centre at once. Your bishops get open roads."),
      f(`${KG} d5 exd5 Nf6`, "+f6d5", "Do not rush to take back. Bring a knight out and attack the pawn."),
    ] }),
  guide("Petrov's Defense", ["Petrov's Defense", "Russian Game"], "Black answers an attack with an attack. It is solid, but you must know one move.", PE,
    { rule: "Take, step back, and enjoy your extra time.", frames: [
      f(`${PE} Nxe5`, "+e5", "Take the pawn. Black would like to do the same to you."),
      f(`${PE} Nxe5 d6 Nf3`, "+f3", "Step back when you are asked. The pawns will be even."),
      f(`${PE} Nxe5 d6 Nf3 Nxe4 d4`, "+d4 e4", "Take the centre. Your bishops have open roads and that black knight can be chased."),
    ] },
    { rule: "Chase the knight first. Only then take the pawn.", frames: [
      f(`${PE} Nxe5`, "!e5", "Do not copy White here. First things first."),
      f(`${PE} Nxe5 d6`, "+d6e5", "Kick the knight away."),
      f(`${PE} Nxe5 d6 Nf3 Nxe4`, "+e4", "Now take. Everything is even and you are safe."),
    ] },
    { who: "black", title: "Copying White one move too long", move: 7, frames: [
      f(`${PE} Nxe5 Nxe4`, "e4 e8", "You copied White. But your king stands on the same open line as the knights."),
      f(`${PE} Nxe5 Nxe4 Qe2`, "!e2e4", "The queen attacks your knight. If it runs away, look at the line behind it."),
      f(`${PE} Nxe5 Nxe4 Qe2 Nf6 Nc6+`, "!e2e8 !c6d8", "The knight jumps away with check from the queen, and it attacks your queen too."),
    ] }),
  guide("Philidor Defense", ["Philidor Defense"], "Black guards e5 with a pawn. It is sturdy, but the dark bishop gets less room.", PH,
    { rule: "Open the centre while Black is still packed in.", frames: [
      f("e4 e5 Nf3 d6", "f3e5 d6e5", "Black guards the pawn, but shuts in the bishop on f8."),
      f(PH, "+d4e5", "Attack at once. You have more room, so open the game."),
      f(`${PH} exd4 Nxd4 Nf6 Nc3`, "+d4 +c3 +e4", "Your knights stand well in the centre. Castle and enjoy the space."),
    ] },
    { rule: "Stay compact, castle, and wait for your moment.", frames: [
      f(`${PH} exd4 Nxd4 Nf6`, "+f6e4", "Trade in the centre, then come out with an attack on e4."),
      f(`${PH} exd4 Nxd4 Nf6 Nc3 Be7`, "+e7 +e8", "Small steps are fine here. Your king can castle now."),
    ] },
    { who: "black", title: "Pinning the knight too early", move: 5, frames: [
      f(`${PH} Bg4`, "!g4f3", "The pin looks active, but e5 is under attack."),
      f(`${PH} Bg4 dxe5 Bxf3 Qxf3 dxe5`, "f3", "To save the pawn you had to trade your only active piece."),
      f(`${PH} Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4`, "!f3f7 !c4f7", "Queen and bishop aim at f7, and none of your pieces are out."),
    ] }),
  guide("Pirc Defense", ["Pirc Defense", "Modern Defense"], "Black lets White have the centre and aims a bishop at it from the corner.", PI,
    { rule: "Keep your centre firm and castle before you attack.", frames: [
      f("e4 d6 d4", "+e4 +d4", "Black lets you have both centre pawns. Take them gladly."),
      f(`${PI} Nf3 Bg7 Be2 O-O O-O`, "+f3d4 +c3e4", "Each knight guards a centre pawn, and your king is safe."),
    ] },
    { rule: "Let White build, then hit the centre before it rolls.", frames: [
      f(`${PI} Nf3 Bg7`, "+g7", "Your bishop hides behind the knight for now. Once it moves, the bishop hits d4."),
      f(`${PI} Nf3 Bg7 Be2 O-O O-O c6`, "+c6 b7b5", "King first. Then small pawn moves give your pieces room."),
    ] }),
  guide("Early queen attack", ["King's Pawn Game: Wayward Queen Attack", "King's Pawn Game"], "White brings the queen out on move two and hopes for a quick mate on f7.", QH,
    { rule: "The queen came out alone. Bring her friends quickly.", frames: [
      f(QH, "h5e5 h5f7", "Your queen attacks a pawn and looks at f7. A prepared opponent will chase her."),
      f(`${QH} Nc6 Bc4 g6 Qf3 Nf6 Ne2`, "+e2 +c4", "The mate is stopped, so switch plans: knights out and castle."),
    ] },
    { rule: "Guard e5, stop the mate, then chase the queen.", frames: [
      f(`${QH} Nc6`, "+c6e5", "First guard the pawn on e5. Do not panic."),
      f(`${QH} Nc6 Bc4`, "!h5f7 !c4f7", "Now see the danger: queen and bishop both aim at f7."),
      f(`${QH} Nc6 Bc4 g6 Qf3 Nf6`, "+f6 +g6", "Chase her with the g-pawn, then block with the knight. You are ahead already."),
    ] },
    { who: "black", title: "Missing the mate on f7", move: 5, frames: [
      f(`${QH} Nc6 Bc4`, "!h5f7 !c4f7", "Two white pieces aim at the same pawn."),
      f(`${QH} Nc6 Bc4 Nf6`, "!f6", "Attacking the queen feels right, but she does not have to run."),
      f(`${QH} Nc6 Bc4 Nf6 Qxf7#`, "!f7 !c4f7", "Checkmate. The bishop guards the queen, so the king cannot take her."),
    ] }),
  guide("Sicilian with e6", ["Sicilian Defense: French Variation", "Sicilian Defense: Kan", "Sicilian Defense: Taimanov", "Sicilian Defense: Paulsen", "Sicilian Defense: Four Knights", "Sicilian Defense: Pin", "Sicilian Defense: Scheveningen"], "Black keeps the centre pawns low and flexible, and saves the push to d5 for the right moment.", "e4 c5 Nf3 e6",
    { rule: "Look at d6 before anything else.", frames: [
      f("e4 c5 Nf3 e6 d4 cxd4 Nxd4", "+d4b5 d6", "Black's e-pawn has moved, so no pawn guards d6 any more. Your knight can go to b5 and look at it."),
      f("e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3", "+d3e4 c2c4", "If Black stops the jump, your c-pawn is still free. Push it to take d5 and b5 away for good."),
    ] },
    { rule: "Keep knights off b5, and save d5 for when it works.", frames: [
      f("e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6", "+a6b5", "One small move guards b5, so no knight can reach d6 from there."),
      f("e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Bb4", "+b4c3 +f6e4", "The more active way: pin the knight that guards e4, and attack that pawn."),
    ] }),
  guide("Quiet Sicilian", ["Sicilian Defense: Bowdler Attack", "Sicilian Defense: Old Sicilian", "Sicilian Defense: Closed", "Sicilian Defense: McDonnell Attack", "Sicilian Defense: Grand Prix"], "White leaves the centre closed for now. Black gets time to build one.", "e4 c5 Nf3 Nc6 Bc4",
    { rule: "Give the bishop a way back before it is chased.", frames: [
      f("e4 c5 Nf3 Nc6 Bc4", "c4f7 !c4", "This bishop aims at f7, but one small pawn move by Black shuts it out."),
      f("e4 c5 Nf3 Nc6 Bc4 e6 O-O Nf6 d3 d5 exd5 exd5 Bb3", "+b3d5", "When the centre opens, step back to b3. From here it attacks d5 and is hard to trade."),
    ] },
    { rule: "Shut the bishop out with e6, then chase it with d5.", frames: [
      f("e4 c5 Nf3 Nc6 Bc4 e6", "+e6d5 !c4", "The bishop now looks at a wall."),
      f("e4 c5 Nf3 Nc6 Bc4 e6 O-O Nf6 d3 d5", "+d5c4 +d5e4", "And this gains a move while you take the centre."),
    ] }),
  guide("Sicilian Alapin", ["Sicilian Defense: Alapin", "Sicilian Defense: Smith-Morra Gambit Declined"], "White prepares d4 with a pawn, to keep two pawns in the centre.", "e4 c5 c3",
    { rule: "When the knight attacks e4, push past it.", frames: [
      f("e4 c5 c3", "c3d4", "If Black trades on d4, you take back with a pawn and own the centre."),
      f("e4 c5 c3 Nf6 e5 Nd5 d4", "+d4c5 +e5", "You gained space on the knight. Now build the centre behind it."),
    ] },
    { rule: "The c3 pawn blocks White's knight, so your queen can come out.", frames: [
      f("e4 c5 c3 d5 exd5 Qxd5", "+d5 c3", "Early queen moves are usually risky. Here no knight can attack her from c3."),
      f("e4 c5 c3 Nf6 e5 Nd5", "+d5", "The other way: let White push, and then attack the pawn that went too far."),
    ] }),
  guide("French Exchange", ["French Defense: Exchange Variation"], "White trades in the centre at once. It is calm, but only if both sides want it to be.", "e4 e6 d4 d5 exd5 exd5",
    { rule: "In a mirror position, the first active move counts.", frames: [
      f("e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3", "+f3e5 +d3h7", "Bring the bishop to its best diagonal and look at e5."),
      f("e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5", "+g5f6 f6d5", "You are the first to pin. Black has to spend time on the f6 knight."),
    ] },
    { rule: "Your light bishop is free now. Use it first.", frames: [
      f("e4 e6 d4 d5 exd5 exd5", "+c8f5 +c8g4", "The trade opened the diagonal your bishop normally misses in the French."),
      f("e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O", "+c8g4 +d6h2", "Everything White has, you have too. Next you pin the knight or look at h2."),
    ] }),
  guide("Caro-Kann Exchange", ["Caro-Kann Defense: Exchange Variation"], "White trades on d5 and plays for the e5 square. Black plays on the c-file.", "e4 c6 d4 d5 exd5 cxd5",
    { rule: "Take f5 away from Black's bishop, then take e5.", frames: [
      f("e4 c6 d4 d5 exd5 cxd5 Bd3", "+d3f5", "This stops Black's bishop from reaching its favourite square."),
      f("e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4", "+c3d4 +f4e5", "Hold d4 with a pawn and control e5 with the bishop. Your knights come next."),
    ] },
    { rule: "Trade light bishops or get yours out early.", frames: [
      f("e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6", "+c6d4", "Attack d4 first. White has to answer with the c-pawn."),
      f("e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4", "+g4 !d3f5", "f5 is taken away, so your bishop goes to g4 before you play the e-pawn."),
    ] }),
  guide("Ponziani Opening", ["Ponziani Opening"], "White prepares d4 with a pawn move. It gives a big centre, and Black an early chance to hit back.", "e4 e5 Nf3 Nc6 c3",
    { rule: "When the centre is attacked, push first and take back later.", frames: [
      f("e4 e5 Nf3 Nc6 c3", "c3d4", "The plan is to push to d4 and have another pawn ready to take back."),
      f("e4 e5 Nf3 Nc6 c3 Nf6 d4 Nxe4 d5", "+d5c6 !e4", "Do not worry about e4. Your pawn chases one knight, and the other one stands loose."),
    ] },
    { rule: "Hit e4 before White's centre is ready.", frames: [
      f("e4 e5 Nf3 Nc6 c3 Nf6", "+f6e4", "White's last move did not guard e4, so attack it."),
      f("e4 e5 Nf3 Nc6 c3 d5", "+d5e4 c3", "Or strike with the pawn. White's knight cannot come to c3, because a pawn stands there."),
    ] }),
  guide("Bishop's Opening", ["Bishop's Opening"], "White brings the bishop out first and keeps the f-pawn free.", "e4 e5 Bc4",
    { rule: "Guard e4 with the d-pawn, then choose your plan.", frames: [
      f("e4 e5 Bc4", "+c4f7 f2f4", "The bishop comes first, so the f-pawn can still move."),
      f("e4 e5 Bc4 Nf6 d3", "+d3e4 c1", "Guard e4 with a pawn. You also open the way for your other bishop."),
    ] },
    { rule: "Take the centre with c6 and d5.", frames: [
      f("e4 e5 Bc4 Nf6", "+f6e4", "Come out with an attack. White must guard e4 before doing anything else."),
      f("e4 e5 Bc4 Nf6 d3 c6", "+c6d5 d7d5", "Your c-pawn supports the push to d5, which will chase the bishop."),
    ] }),
  guide("Benoni Gambit Accepted", ["Benoni Defense: Benoni Gambit Accepted"], "White takes on c5. Black wins the pawn back and gets a good bishop.", "d4 c5 dxc5",
    { rule: "Let the pawn go and take the centre.", frames: [
      f("d4 c5 dxc5", "c5", "You are a pawn up, but only for a moment. Do not plan to keep it."),
      f("d4 c5 dxc5 e6 e4", "+e4d5", "Black spends time on winning it back. Use that time for the centre."),
    ] },
    { rule: "Win the pawn back, then push in the centre.", frames: [
      f("d4 c5 dxc5 e6", "+f8c5", "Your bishop already attacks the pawn, and it develops when it takes."),
      f("d4 c5 dxc5 e6 e4 Bxc5", "+c5f2", "The pawn is back, and your bishop points at f2."),
    ] }),
  guide("Benoni Defense", ["Benoni Defense"], "Black hits d4 from the side at once. White can push past or take.", "d4 c5",
    { rule: "Push past and enjoy the space.", frames: [
      f("d4 c5 d5", "+d5e6 +d5c6", "Your pawn takes two good squares from the black pieces."),
      f("d4 c5 d5 d6 e4 Nf6 Nc3 g6 Nf3 Bg7", "+d5 +e4 +c3e4", "Build behind it. You have more room on the whole board."),
    ] },
    { rule: "If White takes on c5, do not hurry. It comes back.", frames: [
      f("d4 c5 dxc5 e6", "+f8c5", "Your bishop already attacks the pawn, and it develops when it takes."),
      f("d4 c5 d5 d6 e4 Nf6 Nc3 g6 Nf3 Bg7", "+g7 c5", "If White pushes, aim your bishop down the long diagonal and prepare a push of the b-pawn."),
    ] },
    { who: "white", title: "Holding on to the c5 pawn", move: 4, frames: [
      f("d4 c5 dxc5 e6 b4", "b4c5", "White guards the extra pawn. It looks solid."),
      f("d4 c5 dxc5 e6 b4 a5 c3 axb4 cxb4", "b4 a1", "Black chips away, and the long diagonal to White's rook falls open."),
      f("d4 c5 dxc5 e6 b4 a5 c3 axb4 cxb4 Qf6", "+f6a1", "The queen looks straight at the rook in the corner. White loses a whole piece or more."),
    ] }),
];

/** The lesson whose name fits a full opening name best. A longer match wins, so a variation can have its own lesson. */
export function guideFor(name: string): Guide | null {
  let best: Guide | null = null, length = 0;
  for (const g of GUIDES) for (const c of g.covers) if (name.startsWith(c) && c.length > length) { best = g; length = c.length; }
  return best;
}
export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug) ?? null;
