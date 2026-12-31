import type { Side } from "./types";

// What comes after the opening moves: the middlegame each opening leads to and how to play it. Pictures use the same short
// marks as openingGuides.ts, and the same test checks them.

/** [moves, marks, caption] */
type Shot = [string, string, string];
export type RawPlan = {
  /** The heart of the position for this side. */
  aim: string; shots: Shot[];
  /** Which pieces to keep, and which to trade. */
  trade: string;
  /** Pawn pushes that carry the plan. The app checks whether the player got them in. */
  breaks: string[];
};

const IT = "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 Nbd2";
const RL = "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3";
const SC = "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4";
const FK = "e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6 Bg5";
const SI = "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O";
const FR = "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3";
const CK = "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3";
const SD = "e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6";
const QD = "d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 Nbd7 Nf3 Re8 O-O c6 Qc2 Nf8 Rab1";
const QA = "d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Bb3 Nc6 Nc3 cxd4 exd4 Be7";
const SL = "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Nbd7 e4";
const LO = "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3";
const KI = "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 Bd2 Nf6 f3 f4";
const EN = "c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O a3 Be6 b4";
const VI = "e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3";
const KG = "e4 e5 f4 exf4 Nf3 d5 exd5 Nf6 Bc4 Nxd5 O-O Be7 d4 O-O Bxd5 Qxd5 Bxf4";
const PE = "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7 c4";
const PH = "e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7 Be2 O-O O-O Re8";
const PI = "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6 a4";
const SE = "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6 O-O-O", SQ = "e4 c5 Nf3 Nc6 Bc4 e6 O-O Nf6 d3 d5 exd5 exd5 Bb3 Be7";
const AL = "e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6", FX = "e4 e6 d4 d5 exd5 exd5", CX = "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4";
const PZ = "e4 e5 Nf3 Nc6 c3", BO = "e4 e5 Bc4 Nf6 d3", BG = "d4 c5 dxc5 e6 e4 Bxc5 Nf3", BE = "d4 c5 d5 d6 e4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O";
const QH = "e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 Ne2 Bg7";

export const PLANS: Record<string, Record<Side, RawPlan>> = {
  "italian-game": {
    white: { aim: "Nothing is forced here, so the better manoeuvre wins. Your queenside knight has no future on d2: send it to g3, where it watches f5, and hold back d4 until your pieces can support it.",
      shots: [
        [IT, "d2f1 +b3f7", "The knight on d2 blocks its own bishop. The rook has left f1, so the knight can use that square to cross over."],
        [`${IT} h6 Nf1 Re8 Ng3`, "+g3f5 f5", "From g3 it eyes f5. A knight there attacks g7 and is awkward to chase, because pushing the g-pawn opens Black's king."],
        [`${IT} h6 Nf1 Re8 Ng3 Be6 d4`, "+d4e5 +e1e4", "Only now push. The rook already guards e4, so Black cannot answer by simply taking on e4."],
      ], trade: "Keep the b3 bishop unless Black pays for it with an open f-file or a slower game. Trade it on your terms, not because it is offered.", breaks: ["d4"] },
    black: { aim: "White's setup is slow, and the b3 bishop is its best piece. Neutralise that bishop, then watch for the moment when d5 works.",
      shots: [
        [`${IT} Be6`, "+e6b3 f7e6", "Offer the trade. If White takes, your f-pawn takes back, your rook gets an open file, and you guard d5 and f5."],
        [`${IT} h6 h3 Re8 Nf1 Be6 Bc2 d5`, "+d5e4 +e6d5", "The bishop has stepped back, so the centre is yours. This push gives your pieces the space White was hoping for."],
      ], trade: "Keep the a7 bishop: it presses f2 for the whole game. Trade the other one for the bishop on b3.", breaks: ["d5"] } },
  "ruy-lopez": {
    white: { aim: "You want pawns on d4 and e4 with Black unable to resolve the tension. The one who closes or trades in the centre usually helps the other side.",
      shots: [
        [RL, "+c3d4 h3", "h3 stops the pin on your f3 knight. That knight is what makes d4 possible, so this quiet move is part of the plan."],
        [`${RL} Na5 Bc2 c5 d4`, "+d4c5 +d4e5", "Leave the pawns facing each other. Black must keep both of them guarded, and that ties pieces down."],
        [`${RL} Na5 Bc2 c5 d4 Qc7 Nbd2`, "d2f1 c2e4", "The knight goes by f1 to g3 or e3. If the centre closes later, it is already near Black's king."],
      ], trade: "Keep the c2 bishop. It looks passive, but it stands behind e4 and points at the king once the centre moves.", breaks: ["d4"] },
    black: { aim: "You have a firm e5 point and more room on the queen's side. Use the c-pawn to question d4 before White's knights reach your king.",
      shots: [
        [`${RL} Na5`, "+a5b3 c7c5", "You gain a move on the bishop and, more importantly, clear the c-pawn's path."],
        [`${RL} Na5 Bc2 c5 d4 Qc7`, "+c5d4 c7", "The queen backs up the centre and already stands on the file that will open if pawns are traded on d4."],
      ], trade: "The a5 knight is offside until you bring it back to c6 or c4. Do not leave it there: this is the most common strategic mistake in this line.", breaks: ["c5", "d5"] } },
  "scotch-game": {
    white: { aim: "Black's queenside pawns are damaged, and your e5 pawn takes f6 away from the knight. Keep that pawn alive and an ending will favour you.",
      shots: [
        ["e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5", "+e5f6 c6 c7", "Two black pawns share one file. They are clumsy later, but for now they open lines for Black's pieces."],
        [SC, "+c4d5 +e2e5", "Push the knight off its centre square. The cost is a slower kingside, so do not follow with more pawn moves than you need."],
      ], trade: "Queens off suits you, since the pawn damage stays and the counterplay goes. Avoid giving up e5 to make the trade.", breaks: ["f4", "c4"] },
    black: { aim: "Your structure is worse, so your pieces must be better. The e5 pawn is far from home: every move should make it harder to hold.",
      shots: [
        [`${SC} Ba6`, "+a6c4 !c4d5", "The pawn attacks your knight, but it is tied to the bishop's diagonal, with White's queen and king behind it."],
        [`${SC} Ba6 b3 g6`, "f8g7 +e7e5", "The bishop goes to g7, where it attacks e5, with the rook in the corner behind that pawn."],
      ], trade: "Keep queens on while White's king is in the centre. Trade them only when e5 falls.", breaks: ["d6", "f6", "d5"] } },
  "four-knights-game": {
    white: { aim: "The position is symmetrical, so the pin on f6 is your extra option. Use it to win the bishop pair, then open the centre for the bishops.",
      shots: [
        [FK, "+g5f6 c3d5", "The pin is real, because a knight jump to d5 would hit f6 a second time. Black usually has to give up a bishop to stop that."],
        [`${FK} Bxc3 bxc3 Qe7 Re1 Nd8 d4`, "+d4e5 +c3d4", "You own both bishops, and the doubled pawn supports d4. Doubled pawns that control the centre are an asset."],
      ], trade: "Keep both bishops once you get them, and open the game slowly. Do not trade on f6 without a concrete reason.", breaks: ["d4", "f4"] },
    black: { aim: "Do not copy White for too long: the side that moves first profits from symmetry. Trade on c3, then reroute the c6 knight.",
      shots: [
        [`${FK} Bxc3 bxc3 Qe7`, "+e7e5 c3", "You gave up a bishop, but the jump to d5 is gone and White's pawns are less flexible."],
        [`${FK} Bxc3 bxc3 Qe7 Re1 Nd8`, "+d8e6", "This looks backwards, but from e6 the knight asks the g5 bishop to decide and controls d4 and f4."],
      ], trade: "With knights against bishops, keep the centre closed. Every open diagonal helps White.", breaks: ["d5"] } },
  "sicilian-defense": {
    white: { aim: "Black's pawn on e5 left a hole on d5. The whole middlegame is about getting a piece there that Black cannot trade off.",
      shots: [
        [SI, "+c3d5 !f6d5 !e6d5", "Count who controls d5. Black's knight and bishop both do, so jumping in at once only leads to trades."],
        [`${SI} Nbd7 g4`, "+g4g5 f6", "This is not only an attack. The pawn goes to g5 to drive away the knight that guards d5."],
      ], trade: "Trade off the pieces that guard d5. Your dream is a knight on d5 against a black bishop on dark squares.", breaks: ["g4", "f4", "g5"] },
    black: { aim: "You accepted a weak d5 square for central space. Make it harmless: guard it with pieces, and be the first to create threats.",
      shots: [
        [SI, "d5 +f6d5 +e6d5", "Two pieces watch the hole. Trading either of them carelessly hands White the square for good."],
        [`${SI} Nbd7 g4 b5`, "+b5b4 c3", "The kings are on opposite sides, so speed counts. Next this pawn hits the knight on c3, the one that wants d5."],
      ], trade: "Never let your last guard of d5 go for a piece that was not aiming there. If d5 can be played safely yourself, it solves everything.", breaks: ["b5", "d5"] } },
  "french-defense": {
    white: { aim: "Your chain gives you space on the king's side, and d4 pays for it. Solve d4 first, and the attack then comes almost by itself.",
      shots: [
        [`${FR} Qb6 a3`, "b2b4 !b6b2", "This small move prepares b4. You gain room on the side where Black hoped to play."],
        [`${FR} Qb6 a3 Nh6 b4 cxd4 cxd4 Nf5 Bb2`, "+b2d4 +f3d4 !f5d4 !c6d4", "Black attacks d4 three times. The bishop is modest on b2, but d4 holds, and Black has run out of ways to attack it."],
      ], trade: "Black's light bishop is a prisoner of its own pawns, so do not trade it. Your bishop from f1 is your attacker: keep it.", breaks: ["b4", "f4", "c4"] },
    black: { aim: "White's chain has a base on d4 and a head on e5. Attack the base with c5, and when White is busy holding it, hit the head with f6.",
      shots: [
        [`${FR} Bd7 Be2 f6`, "+f6e5 +c5d4", "Now both ends are under fire. If the e5 pawn goes, your pieces suddenly have the centre."],
        [`${FR} Qb6 a3 c4`, "b3 +c6a5", "If White stops your pressure with a3, close the side. The b3 square is weak, and your knight goes by a5 to reach it."],
      ], trade: "Trade your light bishop whenever you can, for example through b5 or a6. Of all your pieces it has the least to do.", breaks: ["c5", "f6"] } },
  "caro-kann-defense": {
    white: { aim: "Black is solid but slow. Open the position while the black king is still in the centre, with c4 or a trade on c5.",
      shots: [
        [CK, "+e3d4 c2c4", "Support d4 with a piece and keep your c-pawn free. It is your battering ram against d5."],
        [`${CK} cxd4 Nxd4 Ne7 O-O Nbc6 Bb5`, "+b5c6 +d4f5", "You are castled and Black is not. Your threats on c6 and f5 win time for opening the centre."],
      ], trade: "Your knight for the f5 bishop is a good deal: that bishop is the reason Black chose this opening.", breaks: ["c4"] },
    black: { aim: "You have a better version of the French, with the bishop outside. Your target is e5: once d4 is traded off, nothing guards it naturally.",
      shots: [
        [`${CK} Nd7 O-O Ne7`, "+e7c6 +c5d4", "The knight goes to e7 because your bishop and pawns need f5. From there it chooses between c6 and g6."],
        [`${CK} cxd4 Nxd4 Ne7 O-O Nbc6`, "+c6d4 +c6e5", "With d4 gone, the e5 pawn has lost its base. Your pieces can now gang up on it."],
      ], trade: "Trade knights to ease your cramped side, but make White spend time to get your f5 bishop.", breaks: ["c5", "f6"] } },
  "scandinavian-defense": {
    white: { aim: "You are ahead in development, but Black's wall on c6 and e6 is hard. Use the queen on a5: line up on her, then jump.",
      shots: [
        [SD, "c3d5 a5", "Your d2 bishop is hidden behind the knight. When the knight jumps away, the bishop attacks the queen."],
        [`${SD} Qe2 Bb4 a3 Nbd7 O-O Bxc3 Bxc3 Qc7 Ne5`, "+e5f7 +e5", "Black gave up a bishop to stop the jump. Now you have two bishops and a knight on a square no pawn can attack."],
      ], trade: "Keep the bishop pair and avoid trading everything. A plain ending against that pawn wall is only equal.", breaks: ["d5"] },
    black: { aim: "This is the same pawn wall as in the Caro-Kann: no weaknesses, slightly less room. Trade a pair or two of pieces and the lack of room stops mattering.",
      shots: [
        [SD, "+c6d5 +e6d5", "Two pawns guard d5, so White's only natural push is stopped. That is why this wall is so hard to break."],
        [`${SD} Nd5 Qd8 Nxf6+ Qxf6 Qe2 Bg4`, "+g4f3 f3d4", "Let White trade on f6. Then pin the knight, because it is the piece that guards d4."],
      ], trade: "Trade your light bishop for the f3 knight if d4 becomes weak. Trade knights almost always.", breaks: ["c5"] } },
  "queens-gambit-declined": {
    white: { aim: "After the trade on d5 you have two queenside pawns against three. Attack with the smaller group: the b-pawn goes to b5 to leave Black with a weak pawn on c6 or d5.",
      shots: [
        [QD, "+b1 b2b4", "This is the start of the minority attack. The rook goes behind the b-pawn before it runs."],
        [`${QD} Ng6 b4`, "+b4b5 c6", "When the pawn reaches b5, Black is unhappy either way. After a trade on c6, that pawn stays weak on an open file."],
      ], trade: "Trade dark bishops and keep a knight that can reach c5. Your rooks belong on the b-file and c-file, not on the king's side.", breaks: ["b4", "b5", "e4"] },
    black: { aim: "White will be faster on the queen's side, so do not only defend there. The e4 square is yours: put a knight on it and play towards the king.",
      shots: [
        [`${QD} Ne4`, "+e4c3 +d5e4", "Your d-pawn supports this knight, and White has no f-pawn move that chases it without weakening e3."],
        [`${QD} Ne4 Bxe7 Qxe7`, "+e7e4 +e4", "Trading a pair of bishops eases your game. Queen, rook and knight now line up on the e-file."],
      ], trade: "Trade the dark bishops. Your c8 bishop matters more than it looks: use it on f5 to swap off White's attacker on d3.", breaks: ["c5"] } },
  "queens-gambit-accepted": {
    white: { aim: "You often get a lone pawn on d4. It is weak in an ending and strong in the middlegame, because it gives your knight e5 and threatens to push on.",
      shots: [
        [QA, "+d4 f3e5 +d4d5", "The pawn has no neighbours, but look at what it controls. You want activity now, not trades."],
        [`${QA} Re1 O-O a3 b5 d5`, "+d5e6 +d5c6", "This is the key push. It opens lines for bishop and rook while Black is still finishing development."],
      ], trade: "Every trade makes d4 weaker. Keep the queens and the b3 bishop, and play before Black blocks d5.", breaks: ["d5", "e4"] },
    black: { aim: "Leave White with a lone pawn on d4, then stop it. A black piece sitting on d5 turns White's proud pawn into a target.",
      shots: [
        [QA, "+f6d5 +c6d4", "First control d5. As long as the pawn cannot advance, White's bishop on b3 looks at a wall."],
        [`${QA} Re1 O-O a3 Na5 Bc2 b5`, "c8b7 d5", "You chase the bishop off its diagonal. Your own bishop goes to b7 and adds one more guard to d5."],
      ], trade: "Trade minor pieces, knights first. With fewer pieces, White cannot attack and d4 needs constant care.", breaks: ["c5", "b5"] } },
  "slav-defense": {
    white: { aim: "You have the big centre, Black has active bishops. Get e4 in, and then use the space before Black finds c5.",
      shots: [
        [SL, "+e4f5 +e2e4", "The queen on e2 made this push possible. The bishop must move, and you own the centre."],
        [`${SL} Bg6 Bd3`, "+d3e4 !g6e4", "Guard e4 before you do anything else. The pawn on a4 has left a hole on b4, so your centre must earn its keep."],
      ], trade: "Offer to trade light bishops only when e4 is secure. The bishop on b4 is Black's best piece, so chase it when you can.", breaks: ["e4"] },
    black: { aim: "You gave White the centre in exchange for bishops outside your pawns and the b4 square. Now make the centre a target.",
      shots: [
        [SL, "+b4c3 b4", "White's a-pawn went to a4, so no white pawn can ever chase you from b4. A piece there is safe for good."],
        [`${SL} Bg6 Bd3 Bh5`, "+h5f3 f3d4", "Pin the knight that guards d4. Then push c5 or e5 while it cannot move freely."],
      ], trade: "Give up the h5 bishop for the f3 knight if it lets you win the fight for d4.", breaks: ["c5", "e5"] } },
  "london-system": {
    white: { aim: "Many players finish the setup and then have no plan. There are two: a knight on e5 backed by the f-pawn, or the centre push e4. Decide by looking at who controls e5.",
      shots: [
        [`${LO} b6 Ne5`, "+e5 +d3h7 f2f4", "Black did not fight for e5, so take it. The f-pawn will hold the knight there, and your d3 bishop points at h7."],
        [`${LO} Qe7`, "!c6e5 !d6e5 +d2e4", "Here Black fights for e5 and wants to push there. Switch plans: play for e4 yourself, before Black gets the centre."],
      ], trade: "If Black takes on g3, take back with the h-pawn when you have not castled: the open h-file is worth more than a neat structure.", breaks: ["e4", "f4"] },
    black: { aim: "White's setup is comfortable only if you let e5 go. Trade the dark bishops and prepare the push to e5 yourself.",
      shots: [
        [`${LO} Qe7`, "+e6e5 +c6e5 +d6e5", "Three pieces support the push. If it works, White's solid triangle suddenly has to defend."],
        ["d4 d5 Bf4 Nf6 e3 c5 c3 Qb6 Qb3 c4", "+c4b3 a8", "The other way is to gain space at once. If queens are traded on b6, your a-pawn takes back and your rook has an open file."],
      ], trade: "Trade the dark bishops. White's whole attack on your king runs over dark squares and e5.", breaks: ["c5", "e5"] } },
  "kings-indian-defense": {
    white: { aim: "Read the locked pawns like arrows. Yours point at the queen's side, so your play is c5 and the c-file. You must arrive before Black reaches your king.",
      shots: [
        [KI, "+c4c5 +d3c5", "The knight went to d3 for exactly this: it supports c5. Do not spend moves defending the king before you must."],
        [`${KI} c5 g5 cxd6 cxd6 Nb5`, "+b5d6 +b5c7 c7", "The file is open and c7 is the way in. Black has to defend there with pieces that wanted to attack."],
      ], trade: "Trade Black's c8 bishop if you possibly can. Almost every black attack needs it for a sacrifice near h3.", breaks: ["c5"] },
    black: { aim: "The centre is locked, so nobody can punish you for attacking with pawns. Count tempi, not material: the game is a race.",
      shots: [
        [KI, "+f4 +g6g5", "Lock with f4 rather than trading on e4. Now the g-pawn and h-pawn can run at White's king."],
        [`${KI} c5 g5 Rc1 Ng6`, "+g5g4 +g6h4", "The e7 knight comes over by g6. The push to g4 opens the file for your rook."],
      ], trade: "Never trade the c8 bishop lightly. It has not moved, but it already does its job by looking at h3.", breaks: ["f5", "g5", "g4"] } },
  "english-opening": {
    white: { aim: "You play an open Sicilian with colours reversed and an extra move. Your bishop on g2 and your b-pawn work together against c6 and b7.",
      shots: [
        [EN, "+b4b5 c6 e5", "The b-pawn aims at the c6 knight. If that knight moves, e5 loses its guard."],
        [`${EN} f6 Be3`, "+e3c5 +c3e4", "Two pieces look at c5. A piece there presses b7, and no black pawn can easily chase it."],
      ], trade: "Keep the g2 bishop above all. Trade your dark bishop for the knight on b6 when it helps you take over c5.", breaks: ["b4", "d4", "b5"] },
    black: { aim: "You have more space in the centre, and White has a plan on the queen's side. Keep e5 firm and slow the b-pawn.",
      shots: [
        [`${EN} f6`, "+f6e5 +c6d4", "Guard e5 with a pawn, so your c6 knight is free to jump to d4 when it is attacked."],
        [`${EN} a5 b5 Nd4`, "+d4f3 +a5", "Ask the b-pawn at once. When it passes, your knight lands in the centre, and White's queenside pawns are fixed."],
      ], trade: "Trade on f3 or d4 only if White must take back with a pawn that spoils the g2 bishop's view.", breaks: ["a5", "f5"] } },
  "vienna-game": {
    white: { aim: "You have an advanced e5 pawn and a half-open f-file. Remove the knight on e4, which holds Black's position together.",
      shots: [
        [`${VI} Be7 d4 O-O Bd3`, "+d3e4 +c3e4 e4", "Two pieces hit the e4 knight. Black must support it or give up the centre."],
        [`${VI} Be7 d4 O-O Bd3 f5 exf6 Nxf6 O-O`, "+f3e5 f1", "The centre has cleared. Your next good square is e5, with the rook behind you on the f-file."],
      ], trade: "Trading your c3 knight on e4 is fine even if it costs time. Afterwards your e5 pawn cramps Black's king.", breaks: ["d4", "d3"] },
    black: { aim: "Your knight on e4 is worth a lot as long as it stays. Support it, then undermine e5, because White's king has fewer pawns around it.",
      shots: [
        [`${VI} Nc6`, "+c6e5 +e4c3", "Develop with an attack on e5. White has to defend instead of kicking your e4 knight."],
        [`${VI} Be7 d4 O-O Bd3 f5`, "+f5e4 +d5e4", "Two pawns hold the knight. If White takes in passing, you get an open f-file towards White's king."],
      ], trade: "Trade on c3 only if White was about to win e4. A doubled c-pawn there strengthens White's centre.", breaks: ["f5", "f6", "c5"] } },
  "kings-gambit": {
    white: { aim: "In the modern lines the pawn comes back quickly. What you keep is the f-file and quick pieces, so play on f7 and c7, not for a mate that is not there.",
      shots: [
        [KG, "+f4c7 +f1 d5", "Material is level again. Your bishop hits c7, and your knight can come to c3 and gain time on the queen."],
        [`${KG} c5 Nc3 Qc4`, "+d4d5 d4c5", "Black strikes at d4. Your answer is energy: move forward with tempo rather than guarding the pawn passively."],
      ], trade: "You gave a bishop for a knight, so avoid a slow open game. Knights need squares like e5 and d5 with support.", breaks: ["d4", "c4", "d5"] },
    black: { aim: "Return the pawn and you get two bishops in an open position, with White's king a little bare. Open the centre further.",
      shots: [
        [KG, "+d5d4 c8", "You have both bishops. The more open the board, the more they are worth."],
        [`${KG} c5`, "+c5d4 +d5d4", "Attack d4 at once. When it goes, your bishops get long diagonals towards White's king."],
      ], trade: "Keep the bishop pair. Trading queens is good for you as well, since White's only trump is the initiative.", breaks: ["c5", "d5"] } },
  "petrovs-defense": {
    white: { aim: "The structure is symmetrical except for the knight on e4. Attack its support on d5, and it will have to go back with loss of time.",
      shots: [
        [PE, "+c4d5 +d3e4", "The c-pawn hits d5, the only thing holding the knight. That is why this move belongs here and not earlier."],
        [`${PE} Nb4 Be2 O-O Nc3`, "+c3e4 +c4d5", "Step back calmly and keep the bishop. The pressure on d5 and e4 is still there, and Black's b4 knight is far from the centre."],
      ], trade: "Do not trade everything on e4 too soon. A symmetrical ending is what Black wants.", breaks: ["c4"] },
    black: { aim: "Your knight on e4 is active but can become a target. Support it with pieces, and get rid of the bishop on d3.",
      shots: [
        [`${PE} Nb4`, "+b4d3 +b4d5", "Attack the bishop that attacks your knight. You also add a guard to d5."],
        [`${PE} Nb4 Be2 O-O Nc3 Bf5`, "+f5e4 +e4c3", "Your bishop stands outside the pawns and holds e4. All your pieces are active, so equality is near."],
      ], trade: "One pair of knights off is welcome. Keep the f5 bishop: it guards your outpost.", breaks: ["c5", "c6"] } },
  "philidor-defense": {
    white: { aim: "You have more room because your e4 pawn faces a pawn on d6. Guard e4 well, then every black freeing move becomes a problem for Black.",
      shots: [
        [PH, "+d4f5 +c3d5", "Both knights have jumps that Black cannot answer with a pawn yet. Keep these options and do not rush them."],
        [`${PH} f4 Bf8 Bf3`, "+f3e4 +c3e4 !e8e4", "The rook looks at e4, so guard it twice. Then e5 becomes a real threat."],
      ], trade: "With more space, avoid trades. Each one gives Black air.", breaks: ["e5", "f4"] },
    black: { aim: "Your position is a coiled spring. All your pieces aim at e4, and one well-timed d5 frees everything.",
      shots: [
        [`${PH} f4 Bf8`, "+e8e4 +f6e4", "The bishop steps back to open the rook's view. White now has to look after e4 for the rest of the game."],
        [`${PH} f4 Bf8 Bf3 c5`, "+c5d4 d4", "Chase the knight from its best square. It costs you a weak d6 pawn, but your pieces get active in return."],
      ], trade: "Trade a pair of knights to get breathing room. Keep the rook on e8 as long as e4 is a target.", breaks: ["d5", "c5"] } },
  "pirc-defense": {
    white: { aim: "Your centre is bigger, and Black wants you to push too early. Stop the b-pawn, support e4, and let Black show a plan first.",
      shots: [
        [PI, "+a4b5 +c3b5", "Black prepared the push of the b-pawn. With a4 you stop it before it chases the knight that holds e4."],
        [`${PI} Nbd7 Re1 e5 Bf1`, "+e1e4 +d4e5", "The bishop steps back so the rook sees e4. Now Black's trade on d4 no longer comes with an attack on that pawn."],
      ], trade: "Trade the g7 bishop if you get the chance, with queen and bishop on the c1 diagonal. Black's king is weak without it.", breaks: ["e5", "a4", "a5"] },
    black: { aim: "Hit the centre when White can no longer answer by pushing past. After the trade on d4, your g7 bishop finally sees the whole board.",
      shots: [
        [`${PI} Nbd7 Re1 e5`, "+e5d4 +d7c5", "Challenge d4. If the pawn there disappears, the d7 knight has a perfect square on c5."],
        [`${PI} Nbd7 Re1 e5 Bf1 exd4 Nxd4 Re8`, "+d7c5 +e8e4", "You gave up your centre pawn for clear targets. Rook and both knights work against e4."],
      ], trade: "Keep the g7 bishop. It guards your king and is the reason the whole setup works.", breaks: ["e5", "c5", "b5", "d5"] } },
  "early-queen-attack": {
    white: { aim: "The mate threat is gone, so what remains is a slow Italian with your queen on f3. Use her there: work on the f6 knight and d5.",
      shots: [
        [`${QH} Nbc3 d6 d3`, "+c3d5 +c1g5 f6", "Knight to d5 and bishop to g5 would both hit f6, which your queen already attacks. That is your only real source of pressure."],
      ], trade: "Do not trade queens in a hurry. If she must leave f3, let her go to g3 or e3 and not back home.", breaks: ["f4", "d4"] },
    black: { aim: "White's queen stands where a knight belongs. Take the squares she no longer covers, above all d4, and win the bishop pair.",
      shots: [
        [`${QH} d3 Na5`, "+a5c4", "The c4 bishop is White's only attacking piece. Trade your knight for it and the danger is over."],
        [`${QH} d3 d6 Nbc3 Bg4 Qg3`, "+g4e2 +c6d4", "Win another move on the queen. The knight can now settle on d4, where no pawn can quickly drive it off."],
      ], trade: "Your knight for the c4 bishop is always a good deal here.", breaks: ["d5"] } },
  "sicilian-with-e6": {
    white: { aim: "Black kept the centre flexible but gave up control of d6 and the dark squares around it. Take space on the king's side before Black gets d5 in.",
      shots: [
        [`${SE} Bb4 f3`, "+f3e4 !b4c3", "Black's idea is to remove the knight that guards e4. Your f-pawn takes over that job, so the threat is gone."],
        [`${SE} Bb4 f3 O-O g4`, "+g4g5 f6", "Same recipe as against other Sicilians: chase the f6 knight, and d5 stops working for Black."],
      ], trade: "Trade your knight on d4 only when Black's recapture weakens d6 or the c-file. The dark bishop is precious: Black's dark squares are thin.", breaks: ["g4", "e5", "f4"] },
    black: { aim: "Your whole setup waits for one push: d5. Everything before it, the c7 queen, the b4 bishop, the knight on f6, is about making e4 too weak to stop it.",
      shots: [
        [`${SE} Bb4`, "+b4c3 c3e4", "This pin is not about doubling pawns. It removes the only piece that guards e4 and d5 at the same time."],
        [`${SE} Bb4 f3 Ne5`, "+e5c4 c4", "White answered with a pawn, which leaves dark squares behind it. Your knight goes to c4 and asks queen and bishop to choose."],
      ], trade: "Give the b4 bishop for the c3 knight only if you gain e4 or d5 at once. Otherwise you miss it on the dark squares.", breaks: ["d5", "b5"] } },
  "quiet-sicilian": {
    white: { aim: "Without d4 you have no lead in development, so do not attack as if you had one. Your target is Black's centre once it advances: pressure d5 with pieces.",
      shots: [
        [`${SQ} Bg5 O-O Nc3`, "+b3d5 +c3d5 +g5f6", "Black pushed to d5, and that pawn now needs care. Knight and bishop hit it, and the pin removes one guard."],
        [`${SQ} Re1 O-O Bg5`, "+e1e7 +g5f6", "Your rook takes the open file first. Black's pieces are tied to small defensive jobs."],
      ], trade: "The b3 bishop decides this position. If Black pushes on to c4 or d4, make sure it does not get buried.", breaks: ["d4", "f4"] },
    black: { aim: "White did not challenge you, so you may take the centre yourself. The e6 pawn blunts the bishop on c4, and d5 then wins time on it.",
      shots: [
        ["e4 c5 Nf3 Nc6 Bc4 e6 O-O Nf6 d3 d5", "+d5c4 +d5e4", "This is the whole point of e6. White spent moves on a bishop that you now chase."],
        [`${SQ} h3 O-O Re1 h6`, "c5 d5", "You own the space. Two pawns side by side control the centre, and the small h-pawn move stops the annoying pin."],
      ], trade: "Trade White's b3 bishop if it lets you, with a knight on a5. After that, nobody attacks d5.", breaks: ["d5", "b5", "d4"] } },
  "sicilian-alapin": {
    white: { aim: "You get a real centre, sometimes with a lone d-pawn. The price is that c3 is taken, so your knight develops late.",
      shots: [
        [`${AL} Bc4 Nb6 Bb5`, "+b5c6 +d4e5", "The bishop spent two moves, but so did the knight. Now you remove a piece that attacks your centre."],
        [`${AL} Bc4 Nb6 Bb5 dxe5 Nxe5 Bd7 Nxd7 Qxd7 Nc3`, "d4 +b5c6", "You have a lone d-pawn, two bishops and quick play. Push to d5 as soon as Black cannot stop it."],
      ], trade: "Keep the pair of bishops when you get them. With an isolated pawn you want activity, not exchanges.", breaks: ["d4", "d5"] },
    black: { aim: "White's centre is big but young. Hit e5 with the d-pawn before White has castled, then block the pawn that stays on d4.",
      shots: [
        [AL, "+d6e5 +c6e5", "Two attackers against e5. White must trade or fall behind in development."],
        [`${AL} Bc4 Nb6 Bb5 dxe5 Nxe5 Bd7`, "!b5c6 d4", "Offer trades. Each one makes White's pawn on d4 a little weaker."],
      ], trade: "Trade minor pieces, and keep a knight that can sit on d5.", breaks: ["d6", "d5", "e6"] } },
  "french-exchange": {
    white: { aim: "The structure is symmetrical, so a small imbalance is worth a lot. Decide early: quick c4 and an active lone pawn, or a slow fight for e5 and the e-file.",
      shots: [
        [`${FX} Nf3 Nf6 Bd3 Bd6 O-O O-O c4 dxc4 Bxc4`, "d4 f3e5 +c4f7", "You accept a lone pawn, and in return every piece has an open road. Your knight is heading for e5."],
        [`${FX} Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5 Bg4 Nbd2 Nbd7 c3 c6 Qc2`, "+d3h7 +d2f1", "The slow way: queen and bishop share one diagonal, aimed at h7. The knight leaves by f1 for e3, where it hits g4 and d5."],
      ], trade: "Avoid mass trades on the e-file if you want to win. If Black pins the f3 knight, the route by f1 to e3 or g3 breaks it.", breaks: ["c4"] },
    black: { aim: "White gave you what the French usually denies: a free light bishop. Use it actively, and castle on the long side if you want to play for a win.",
      shots: [
        [`${FX} Bd3 Nc6 Nf3 Bd6 O-O Nge7`, "+c8g4 +e7f5", "The knight goes to e7 on purpose. White can't pin it well there, and your queen's path towards the king's side stays open."],
        [`${FX} Bd3 Nc6 Nf3 Bd6 O-O Nge7 c3 Bg4 Re1 Qd7`, "+g4f3 c8", "You can castle long next. With kings on opposite sides, the symmetry is gone and your h-pawn becomes a weapon."],
      ], trade: "Trade White's d3 bishop, from f5. It is the only piece that attacks your king.", breaks: ["c5", "f6"] } },
  "caro-kann-exchange": {
    white: { aim: "White has the half-open e-file and e5, Black the half-open c-file. Your play is on the king's side. Do not wait for Black's queenside pawns.",
      shots: [
        [CX, "+d3f5 +f4e5", "Your bishops stop Black's from reaching f5 and control e5. That square is your base."],
        [`${CX} Bg4 Qb3 Qd7 Nd2 e6 Ngf3 Bxf3 Nxf3 Bd6 Bxd6 Qxd6 O-O O-O`, "+f3e5 f2f4", "Put your knight in the middle at e5 and back it with the f-pawn. Then a rook can swing across the third row."],
      ], trade: "Trading dark bishops is fine because e5 becomes yours. Keep the d3 bishop: it aims at h7.", breaks: ["f4", "c4"] },
    black: { aim: "You have two queenside pawns against three, and that is an attacking advantage. March the b-pawn to b4 to break c3, exactly like White does in the Queen's Gambit.",
      shots: [
        [`${CX} Bg4 Qb3 Qd7 Nd2 e6 Ngf3 Bxf3 Nxf3 Bd6 Bxd6 Qxd6 O-O O-O`, "b7b5 c3", "This is the starting point of the minority attack. White's c3 pawn is the target, although it looks safe today."],
        [`${CX} Bg4 Qb3 Qd7 Nd2 e6 Ngf3 Bxf3 Nxf3 Bd6 Bxd6 Qxd6 O-O O-O Rae1 Rab8`, "+b8 b7b5", "Rook first, pawn second. When the pawn gets to b4, White ends up with a weak pawn on c3 or d4."],
      ], trade: "Trade your light bishop for the f3 knight or the d3 bishop. Both of them fight for e5 and your king.", breaks: ["b5", "b4", "e5"] } },
  "ponziani-opening": {
    white: { aim: "You spend a move on c3 to get two centre pawns. That only pays if you answer Black's counterattack by pushing, not by taking back.",
      shots: [
        [`${PZ} Nf6 d4 exd4 e5`, "+e5f6 d4", "Do not take back on d4 yet: e4 hangs. Push first, and the knight has to move before you win the pawn back."],
        [`${PZ} Nf6 d4 exd4 e5 Nd5 cxd4`, "+d4 +e5 b1c3", "Now take back. Your two pawns stand side by side and your knight finally gets the c3 square."],
      ], trade: "Trade a knight for the one on d5 when you can. It is the piece that blocks your centre.", breaks: ["d4", "d5"] },
    black: { aim: "The pawn on c3 takes away White's best knight square, so White controls d5 and e4 badly. Strike there at once.",
      shots: [
        [`${PZ} d5`, "+d5e4 c3", "In most openings White answers this push by bringing a knight to c3. Here a pawn stands in its way."],
        [`${PZ} Nf6 d4 Nxe4 d5 Ne7 Nxe5 Ng6`, "+g6e5 +e4", "Your knight comes round to challenge the one on e5. Material is level and White's lead is small."],
      ], trade: "Trade White's e5 knight. Without it the advanced d-pawn is more of a target than a threat.", breaks: ["d5", "d6"] } },
  "bishops-opening": {
    white: { aim: "You keep the f-pawn free by leaving the g1 knight at home for a moment. Choose between the f4 push and a quiet Italian where you skipped some of Black's options.",
      shots: [
        [`${BO} Bc5 Nc3 d6 f4`, "+f4e5 f1", "Because the knight is not on f3 yet, the f-pawn can go. If Black takes, your bishop takes back and the f-file opens."],
        [`${BO} c6 Nf3 d5 Bb3 Bd6 exd5 cxd5 O-O O-O Bg5`, "+g5f6 +b3d5", "Black built a big centre quickly. It needs guards, so attack the guards: the f6 knight first."],
      ], trade: "The bishop on b3 is your long-term asset against d5. Let the other one go for the f6 knight if that wins d5.", breaks: ["f4", "d4"] },
    black: { aim: "White delayed the fight for the centre, so you can take it with c6 and d5. After that, know which of your two centre pawns is loose.",
      shots: [
        [`${BO} c6 Nf3 d5 Bb3 Bd6`, "+d5e4 +d6e5", "You have the centre with gain of time. The bishop does a humble job on d6, because e5 is the pawn White will attack."],
        [`${BO} c6 Nf3 d5 Bb3 Bd6 exd5 Nxd5 O-O O-O`, "+d5f4 e5", "Taking back with the knight avoids a loose d-pawn, and f4 is a fine square for it."],
      ], trade: "Trade White's light bishop from e6 if the chance comes. Your centre is then safe.", breaks: ["d5"] } },
  "benoni-gambit-accepted": {
    white: { aim: "You took on c5 and Black took back. Your e-pawn now has more say in the centre, and the d-file is open for your queen and rook.",
      shots: [
        [`${BG} Nc6 Nc3 Nf6 e5`, "+e5f6 +c3d5 +d1d5", "The push hits the knight. If it goes to d5, you take it, and your queen wins the pawn that takes back."],
        [`${BG} Nc6 Bd3 Nge7 O-O d5 exd5 exd5`, "d5 +f3d4", "Black's d-pawn has no pawn beside it to guard it. Your knight belongs on the square in front of it."],
      ], trade: "Once Black has a lone d-pawn, trade knights and bishops. It gets weaker with every piece that leaves.", breaks: ["e5"] },
    black: { aim: "White took on c5 and you won the pawn back with a good bishop. You have two centre pawns against one. Get d5 in before White clamps down with e5.",
      shots: [
        [`${BG} Nc6 Bd3 Nge7 O-O d5`, "+d5e4 +e7d5", "Your share of the centre. From e7 the knight guards the pawn, and a push to e5 does not chase it."],
        [`${BG} Nc6 Nc3 Nf6 e5 Ng4`, "+g4f2 +c5f2 +c6e5", "If the push hits your knight, go to g4, not to d5. Knight and bishop share a target on f2, and e5 is under fire."],
      ], trade: "Keep the bishop that took on c5. It ties White down to f2.", breaks: ["d5"] } },
  "benoni-defense": {
    white: { aim: "Once you have pushed to d5, that pawn takes the best squares from Black's pieces. The follow-up is a knight on c4 and, when it is ready, e5.",
      shots: [
        [`${BE} O-O Na6 Nd2`, "+d2c4 d6", "The knight has done its job on f3. From c4 it attacks d6 and supports the push to e5."],
        [`${BE} O-O Na6 Nd2 Nc7 a4`, "+a4b5 +c3b5", "Black wants the push to b5. Stop it first. With no queenside play, Black just has less room."],
      ], trade: "Avoid trades: Black is the one who is short of squares.", breaks: ["e5", "f4", "a5"] },
    black: { aim: "White pushed to d5 and has more space. In return you get a target and the long diagonal. Your two pushes are b5 and e6. If you play neither, you will be squeezed.",
      shots: [
        [`${BE} O-O Na6 h3 Nc7`, "+c7b5 b7b5 e7e6", "This odd-looking knight supports both of your pushes. White cannot stop them both for long."],
        [`${BE} O-O Na6 h3 Nc7 a4 b6 Re1 e6`, "+e6d5 +c7d5", "The b-push was stopped, so open the centre. When pawns come off on d5, the rook on f8 goes to the e-file."],
      ], trade: "Trade your light bishop for the f3 knight. It has few good squares, and that knight wants c4.", breaks: ["b5", "e6"] } },
};
