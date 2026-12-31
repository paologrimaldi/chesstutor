export type Side = "white" | "black";

export const THEMES = {
  hanging_piece: "Leaving pieces where they can be taken",
  free_piece: "Good captures you missed",
  allowed_fork: "Walking into forks",
  missed_fork: "Forks you could have played",
  overlooked_tactic: "Tactics you did not see coming",
  missed_tactic: "Tactics you could have played",
  allowed_mate: "Overlooked checkmate threats",
  missed_mate: "Checkmates you missed",
  losing_capture: "Captures that lose material",
  king_safety: "A king left in the open",
  development: "Slow starts",
  endgame: "Endgame slips",
  passive_plan: "Pieces without a job",
} as const;
export type Theme = keyof typeof THEMES;
/** What a mistake is called on screen. "other" fits no pattern. */
export const themeName = (t: Theme | "other") => (t === "other" ? "Other mistake" : THEMES[t]);
export const isTheme = (v: string): v is Theme => Object.hasOwn(THEMES, v);

export type Phase = "opening" | "middlegame" | "endgame";
export type Mark = "good" | "danger" | "idea";

/** A position in a moment is always "the position before the move" plus a list of moves (SAN). */
export type Path = string[];
export type Arrow = { from: string; to: string; kind: Mark };
export type Highlight = { square: string; kind: Mark };
/** A piece's journey over several squares, such as knight d2-b3-c5. */
export type Route = { stops: string[]; kind: Mark };
/** A few words pinned to a square. */
export type Label = { square: string; text: string };
/** Ways to show a plan or a structure. "focus" lights some squares and dims the rest. */
export type Extras = { routes?: Route[]; focus?: string[]; labels?: Label[] };
/** One picture in a visual explanation: a position, what to look at, and a short caption. */
export type Frame = { path: Path; arrows: Arrow[]; squares: Highlight[]; caption: string } & Extras;

export type EngineLine = {
  moves: string[];
  /** Score from the reviewed player's point of view. */
  cp: number | null;
  mate: number | null;
  win: number;
};

export type HumanMove = { san: string; chance: number | null };

export type MomentFacts = {
  ply: number;
  side: Side;
  fenBefore: string;
  previousMove: string | null;
  played: string;
  winBefore: number;
  winAfter: number;
  better: EngineLine[];
  /** What follows after the played move, starting with the opponent's reply. */
  refutation: EngineLine;
  opening: string | null;
  humanMoves: HumanMove[] | null;
  theme: Theme | "other";
  phase: Phase;
  /** Seconds left after the move, and the starting time, when the game recorded them. */
  clock: { left: number; start: number } | null;
};

export type Explanation = {
  mode: "hint_first" | "direct";
  hint: string;
  idea: string;
  frames: Frame[];
  rule: string;
  question: string;
};

/** What the tutor says about one player's recurring mistake. */
export type PatternNote = { insight: string; trigger: string; habit: string; question: string; basedOn: number };

export type Moment = {
  id: string;
  gameId: string;
  facts: MomentFacts;
  explanation: Explanation | null;
};

export type ChatEntry = {
  role: "player" | "tutor";
  text: string;
  board: ({ path: Path; arrows: Arrow[]; squares: Highlight[] } & Extras) | null;
};

export type Player = { id: string; name: string; chesscom: string | null; lichess: string | null; speeds: Speed[] };

/** Game speeds a player can choose, and what the two sites call them. */
export const SPEEDS = {
  bullet: { label: "Bullet", names: ["bullet", "ultraBullet"] },
  blitz: { label: "Blitz", names: ["blitz"] },
  rapid: { label: "Rapid and classical", names: ["rapid", "classical"] },
  daily: { label: "Daily", names: ["daily", "correspondence"] },
} as const;
export type Speed = keyof typeof SPEEDS;
export const speedNames = (speeds: Speed[]): string[] => speeds.flatMap((s) => [...SPEEDS[s].names]);

/** When the tutor interrupts a game against it: at every costly mistake, only at big ones, or never. */
export type Coaching = "all" | "big" | "end";
export type MoveMark = "best" | "good" | "slip" | "mistake";
/** A game against the tutor that is still being played. Kept in the database, so it survives a restart. */
export type Live = {
  level: number; coaching: Coaching;
  sans: string[];
  /** The player's chance of winning and the best move, for the start and after every half-move. */
  wins: number[]; bests: (string | null)[];
  /** For each half-move: how good it was, and the moment that explains it. Empty for the tutor's own moves. */
  marks: (MoveMark | null)[]; moments: (string | null)[];
  /** The tutor has stopped the game to talk about the last move. */
  paused: boolean;
};
/** What the player may see of a game in progress. */
export type PlayState = {
  id: string; playerId: string; side: Side; level: number; coaching: Coaching;
  sans: string[]; marks: Live["marks"]; moments: Live["moments"]; paused: boolean;
  items: { moment: Moment; chat: ChatEntry[] }[];
  /** The tutor's last move was a mistake that the player can use. */
  chance: boolean;
  result: string | null;
};

export type Game = {
  id: string;
  playerId: string;
  source: "chesscom" | "lichess" | "pgn" | "tutor";
  white: string;
  black: string;
  whiteElo: number | null;
  blackElo: number | null;
  result: string;
  playedAt: string | null;
  speed: string | null;
  opening: string | null;
  pgn: string;
  side: Side;
  /** Chance of winning for the reviewed player after each half-move, 0 to 100. */
  graph: number[] | null;
};
