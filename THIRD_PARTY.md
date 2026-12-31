# Third-party software and data

| Part | Licence | How we use it |
| --- | --- | --- |
| Stockfish (`stockfish` on npm) | GPL-3.0 | Separate program, unmodified, reached over text commands |
| Maia-3 (optional, not included) | AGPL-3.0 | Separate program, unmodified, installed by whoever runs the app |
| react-chessboard | MIT | Library |
| chess.js | BSD-2-Clause | Library |
| Next.js, React | MIT | Library |
| PGlite | Apache-2.0 | Library |
| Opening names from lichess-org/chess-openings | CC0-1.0 | `data/openings/*.tsv` |
| Move counts from the Lichess game files (database.lichess.org) | CC0-1.0 | `data/openings/stats.json.gz`, counts only |
| fzstd | MIT | Development tool that unpacks those files |
| Bricolage Grotesque, Atkinson Hyperlegible | OFL-1.1 | Fonts |

Keep the engines as separate, unmodified programs on the server. Do not send them to the browser, link
them into our code or ship them inside a desktop or phone app without legal advice. Do not add
Chessground: its licence would cover the whole site.
