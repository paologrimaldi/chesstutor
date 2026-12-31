# Chess Tutor

Connect a Chess.com or Lichess account. The app reads your recent games, finds the mistakes that keep
costing you points, and teaches each one with pictures on the board. You can open any moment, try your
own moves and talk it through with the tutor.

## Run it

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # then add your Claude API key
npm run build
npm start                    # http://127.0.0.1:3000
```

Without a key you still get the patterns, the lessons and the engine's pictures. The key adds the
tutor's explanations, the comparison of your examples, and the chat.

All settings are listed in `.env.example`. Games are stored in `.data/` on your computer.

### Optional

- **Faster analysis:** `brew install stockfish`, then set `STOCKFISH_PATH` to the output of `which stockfish`.
- **Human-like move predictions:** install [Maia-3](https://github.com/CSSLab/maia3) and set
  `MAIA_COMMAND=maia3-uci --model maia3-5m --device cpu --no-use-amp`. The tutor is then told which moves people at
  the player's level tend to choose, and its own moves in a game come from Maia. This has not been tested with a real Maia yet.

## How it works

1. `importers.ts` reads public games. `scan.ts` works through them one at a time.
2. `analyze.ts` asks Stockfish about every position and studies the moves that cost the most.
3. `themes.ts` names each mistake with fixed rules, so scanning uses no AI. `patterns.ts` counts what repeats.
4. `game.ts` runs a game against the tutor. Every move is checked with Stockfish, and a costly one stops the game
   so the player can try again, see why, or talk about it. `opponent.ts` picks the tutor's moves for a chosen level.
5. `concepts.ts` holds the lessons. Tests check that their moves are legal and that Stockfish agrees with them.
6. `tutor.ts` asks Claude to explain. `checker.ts` replays every move, piece position, arrow and claim of
   checkmate in the answer, and sends mistakes back. It cannot check judgements such as "this square is weak".

### Openings

- `book.ts` is the opening database: names and book moves, plus how often each move is played and wins at four
  rating levels. To refresh the counts, run
  `node scripts/build-opening-stats.mjs https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst`.
  It reads at most 1 GB and keeps no games.
- `repertoire.ts` groups a player's games by opening and pawn structure, finds moves that repeat and cost points, and
  says whether games go wrong in the opening, in the plan after it, or later. It uses no AI.
- `structures.ts` names pawn structures and holds each side's plan. `openingGuides.ts` and `openingPlans.ts` hold the
  lessons. Tests check their moves, arrows and piece positions, and ask Stockfish whether the plans are sound.
- `openingCoach.ts` asks Claude to compare a player's games in one opening, through the same checker.

```bash
npm test
npm run typecheck
```

## Before other people use it online

There is no sign-in. Anyone who can open the app can see every player in it, so it only listens on your
own computer. Read `THIRD_PARTY.md` before changing how the engines are used.

Not affiliated with Chess.com or Lichess.

## Look

The glass panels follow the look of [OpenGlass UI](https://github.com/moekoelueker/open-glass-ui) by Moe Luker (MIT licence).
The pieces, the board and the room are our own models in `tools/art.js`, rendered once into `public/art` with three.js.
Colours and shared pieces are at the top of `src/app/globals.css`. What is drawn on the board is in `BoardMarks.tsx`.
