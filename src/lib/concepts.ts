import type { Frame, Theme } from "./types";

// Hand-written lessons, one per kind of mistake. Every position here is checked by test/concepts.test.ts:
// the moves must be legal, arrows must start on pieces, and Stockfish must agree with what the lesson shows.

export type Concept = {
  area: "Tactics" | "Strategy" | "Common errors";
  what: string;
  fen: string;
  view: "white" | "black";
  frames: Frame[];
  habit: string;
};

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const a = (from: string, to: string, kind: "good" | "danger" | "idea" = "idea") => ({ from, to, kind });
const sq = (kind: "good" | "danger" | "idea", ...squares: string[]) => squares.map((square) => ({ square, kind }));

export const CONCEPTS: Record<Theme, Concept> = {
  hanging_piece: {
    area: "Common errors",
    what: "A piece is in danger when nothing of yours could take back, or when something cheaper can take it. Often it was safe until its guard moved away.",
    fen: "3r2k1/5ppp/8/3n4/8/7P/5PP1/3R2K1 b - - 0 1", view: "black",
    frames: [
      { path: [], arrows: [a("d8", "d5", "good"), a("d1", "d5", "danger")], squares: sq("idea", "d5"), caption: "White's rook aims at your knight, but your own rook guards it. All is well." },
      { path: ["Re8"], arrows: [a("d1", "d5", "danger")], squares: sq("danger", "d5"), caption: "Your rook moves off to look active. Now nobody guards the knight." },
      { path: ["Re8", "Rxd5"], arrows: [], squares: sq("danger", "d5"), caption: "White takes it for free." },
    ],
    habit: "Before you move a piece, ask what it was guarding.",
  },
  free_piece: {
    area: "Common errors",
    what: "Opponents leave pieces unguarded too, or put them where a cheaper piece can take them. Free material is easy to miss when you are busy with your own plan.",
    fen: "6k1/5ppp/4r3/8/1b1Q4/8/5PPP/6K1 w - - 0 1", view: "white",
    frames: [
      { path: [], arrows: [a("d4", "b4", "good")], squares: sq("good", "b4"), caption: "The bishop stands alone. Look around it: no black piece could take back." },
      { path: ["Qxb4"], arrows: [a("e6", "e1", "danger"), a("b4", "e1", "good")], squares: [], caption: "Take it, then check the reply. A rook check on the back row runs into your queen." },
    ],
    habit: "After every opponent move, look for a piece that nobody guards.",
  },
  allowed_fork: {
    area: "Tactics",
    what: "In a fork, one piece attacks two targets at once. You can save only one of them.",
    fen: "6k1/1q3ppp/8/3N4/8/8/5PPP/3R2K1 b - - 0 1", view: "black",
    frames: [
      { path: ["Qc8"], arrows: [], squares: sq("idea", "c8", "g8"), caption: "Your queen and king now stand where one knight jump can reach them both." },
      { path: ["Qc8", "Ne7+"], arrows: [a("e7", "g8", "danger"), a("e7", "c8", "danger")], squares: sq("danger", "c8", "g8"), caption: "The knight lands and hits both. The king has to move first." },
      { path: ["Qc8", "Ne7+", "Kf8", "Nxc8"], arrows: [], squares: sq("danger", "c8"), caption: "So the queen is lost." },
    ],
    habit: "When a knight is near, check which of your pieces it could hit together.",
  },
  missed_fork: {
    area: "Tactics",
    what: "In a fork, one piece attacks two targets at once. A check makes it stronger, because the king must be answered first.",
    fen: "2q3k1/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 1", view: "white",
    frames: [
      { path: [], arrows: [], squares: sq("idea", "c8", "g8", "e7"), caption: "Find the two big targets. Then ask which square sees both of them." },
      { path: ["Ne7+"], arrows: [a("e7", "g8", "good"), a("e7", "c8", "good")], squares: sq("good", "e7"), caption: "One jump attacks king and queen together." },
      { path: ["Ne7+", "Kf8", "Nxc8"], arrows: [], squares: sq("good", "c8"), caption: "The king steps aside and you collect the queen." },
    ],
    habit: "Look at every knight check. Ask what else the knight hits from there.",
  },
  overlooked_tactic: {
    area: "Tactics",
    what: "Many tactics happen along a line. Two of your pieces stand in a row and the front one cannot leave.",
    fen: "4k3/ppq2ppp/8/8/P7/8/5PPP/3R1BK1 b - - 0 1", view: "black",
    frames: [
      { path: ["Qc6"], arrows: [], squares: sq("idea", "c6", "d7", "e8"), caption: "Your queen steps onto the same diagonal as your king." },
      { path: ["Qc6", "Bb5"], arrows: [a("b5", "e8", "danger"), a("a4", "b5", "danger")], squares: sq("danger", "c6"), caption: "The bishop pins her there. She may not leave the line, because your king is behind her." },
      { path: ["Qc6", "Bb5", "Qxb5", "axb5"], arrows: [], squares: sq("danger", "b5"), caption: "The best you can get is a bishop for your queen." },
    ],
    habit: "Before you move, check whether two of your big pieces now share a line.",
  },
  missed_tactic: {
    area: "Tactics",
    what: "When two enemy pieces share a line, attack the front one. When it moves, you take the one behind. This is called a skewer.",
    fen: "3q4/5ppp/3k4/8/8/8/5PPP/R5K1 w - - 0 1", view: "white",
    frames: [
      { path: [], arrows: [], squares: sq("idea", "d6", "d8"), caption: "King and queen stand on the same file, with nothing between them." },
      { path: ["Rd1+"], arrows: [a("d1", "d6", "good")], squares: sq("good", "d6"), caption: "Check along that file. The king has to step out of the way." },
      { path: ["Rd1+", "Kc5", "Rxd8"], arrows: [], squares: sq("good", "d8"), caption: "And the queen behind it falls." },
    ],
    habit: "Look for two enemy pieces on one line. Then find a move that lands on that line.",
  },
  allowed_mate: {
    area: "Tactics",
    what: "Your own pawns can trap your king. If a rook or queen reaches the back row, there is nowhere to go.",
    fen: "1r4k1/p4ppp/8/8/8/1P6/5PPP/3R2K1 b - - 0 1", view: "black",
    frames: [
      { path: [], arrows: [a("b8", "d8", "good")], squares: sq("idea", "f7", "g7", "h7"), caption: "Three pawns wall your king in. Your rook is the only guard of the back row." },
      { path: ["Rxb3"], arrows: [a("d1", "d8", "danger")], squares: sq("danger", "d8"), caption: "The rook grabs a pawn, and the back row is open." },
      { path: ["Rxb3", "Rd8#"], arrows: [a("d8", "g8", "danger")], squares: sq("danger", "g8", "f8", "h8"), caption: "Checkmate. The king cannot step out past its own pawns." },
    ],
    habit: "Before you grab something, look at every check your opponent has.",
  },
  missed_mate: {
    area: "Tactics",
    what: "Mates are easy to miss when you stop at the first good move. Start by finding the squares the king cannot use.",
    fen: "6k1/p4ppp/8/8/8/8/1r3PPP/3R2K1 w - - 0 1", view: "white",
    frames: [
      { path: [], arrows: [], squares: sq("idea", "f7", "g7", "h7"), caption: "Black's king is boxed in by its own pawns. It can move only along the back row." },
      { path: ["Rd8#"], arrows: [a("d8", "g8", "good")], squares: sq("good", "f8", "g8", "h8"), caption: "So one rook check along that row is checkmate." },
    ],
    habit: "Look at every check first, even the ones that seem silly.",
  },
  losing_capture: {
    area: "Common errors",
    what: "A capture is only good if you like what happens after your opponent takes back.",
    fen: "3r2k1/pp3ppp/2p5/3p4/8/2P1P3/PP3PPP/3R2K1 w - - 0 1", view: "white",
    frames: [
      { path: [], arrows: [a("d1", "d5", "idea"), a("c6", "d5", "danger"), a("d8", "d5", "danger")], squares: sq("idea", "d5"), caption: "Count first. You attack the pawn once, and it is guarded twice." },
      { path: ["Rxd5"], arrows: [a("c6", "d5", "danger")], squares: sq("danger", "d5"), caption: "You win a pawn, but your rook now stands where a pawn can take it." },
      { path: ["Rxd5", "cxd5"], arrows: [], squares: sq("danger", "d5"), caption: "A rook for a pawn is a bad deal." },
    ],
    habit: "Before a capture, count the attackers and the guards, and see who takes last.",
  },
  king_safety: {
    area: "Strategy",
    what: "While your king stays in the middle, every open line points at it. Castling takes it off those lines.",
    fen: "4r1k1/ppp2ppp/2n5/8/8/2N5/PPP1BPPP/R3K2R w KQ - 0 1", view: "white",
    frames: [
      { path: [], arrows: [a("e8", "e1", "danger")], squares: sq("danger", "e1", "e2"), caption: "The middle is open and a rook looks straight at your king. Only one bishop stands between them." },
      { path: ["O-O"], arrows: [a("f1", "e1", "good")], squares: sq("good", "f2", "g2", "h2"), caption: "Castle. Three pawns now cover your king, and your rook has joined the game." },
    ],
    habit: "If the middle opens and you have not castled, castle first.",
  },
  development: {
    area: "Strategy",
    what: "In the opening, each move should bring out a new piece. Moving one piece again and again leaves the others asleep.",
    fen: START, view: "white",
    frames: [
      { path: ["e4", "e5", "Qh5"], arrows: [a("h5", "e5", "idea")], squares: [], caption: "The queen comes out early to attack a pawn." },
      { path: ["e4", "e5", "Qh5", "Nc6", "Bc4", "g6"], arrows: [a("g6", "h5", "danger")], squares: sq("danger", "h5"), caption: "Black guards the pawn with a knight, then chases your queen with a useful move." },
      { path: ["e4", "e5", "Qh5", "Nc6", "Bc4", "g6", "Qf3", "Nf6"], arrows: [], squares: [...sq("danger", "b1", "c1", "g1"), ...sq("good", "c6", "f6")], caption: "Your queen has moved twice. Black has two knights out, and most of your pieces are still at home." },
    ],
    habit: "Until your knights and bishops are out, do not move the same piece twice without a reason.",
  },
  endgame: {
    area: "Strategy",
    what: "When few pieces are left, the king stops hiding and becomes a strong piece. It should walk in front of its pawn.",
    fen: "5k2/8/8/8/8/8/4PK2/8 w - - 0 1", view: "white",
    frames: [
      { path: [], arrows: [a("f2", "e5", "idea")], squares: sq("idea", "e2"), caption: "Do not push the pawn yet. The king goes first." },
      { path: ["Kf3", "Kf7", "Kf4", "Kf8", "Ke5"], arrows: [], squares: sq("good", "d6", "e6", "f6"), caption: "The king marches ahead and takes control of the squares in front of the pawn." },
      { path: ["Kf3", "Kf7", "Kf4", "Kf8", "Ke5", "Ke7", "e4"], arrows: [a("e4", "e5", "good")], squares: sq("good", "e5"), caption: "Now the pawn follows behind its king, and Black cannot stop it for long." },
    ],
    habit: "Once the queens are gone, ask how your king can help.",
  },
  passive_plan: {
    area: "Strategy",
    what: "When there is nothing to win at once, find your laziest piece and give it a job.",
    fen: "r4rk1/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R4RK1 w - - 0 1", view: "white",
    frames: [
      { path: [], arrows: [], squares: sq("danger", "a1"), caption: "Which piece does the least? The rook in the corner sees only its own pawn." },
      { path: ["Rad1"], arrows: [a("d1", "d7", "good")], squares: sq("good", "d1", "d7"), caption: "One quiet move, and it controls the whole open file, right into Black's position." },
    ],
    habit: "No threats on the board? Improve the piece that is doing the least.",
  },
};
