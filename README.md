# Chess, with danger in colour

Play chess in your browser against the computer. After every move, your pieces that the computer could take turn **red**, and turn **yellow** if you could take back every way it might capture them.

**Play:** https://gggggnever-cmd.github.io/chess/

- Works on phones, foldables and computers. "Add to Home screen" installs it, and it then plays offline.
- Tap a piece to see its moves, tap a dot to move. Castling, en passant and promotion included.
- Five strengths from Beginner to Master, undo, play as White or Black.
- A switch also colours the computer's pieces.

A Zero Studio game. Nothing to pay. Nothing to hide. No ads, no tracking. See [STORY.md](STORY.md) and [PRIVACY.md](PRIVACY.md).

## Credits and licence
- Computer opponent: [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 Lite, from the [Stockfish](https://github.com/official-stockfish/Stockfish) team (GPL-3.0).
- Rules: [chess.js](https://github.com/jhlywa/chess.js) by Jeff Hlywa (BSD-2-Clause).
- Pieces: rendered from the 3D model [A Beautiful Game](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ABeautifulGame) by Moeen Sayed and Mujtaba Sayed, © ASWF, glTF version © Ed Mackey ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), reshaped and recoloured. Details in [art/README.md](art/README.md).

The first two are included unmodified in `vendor/`, with versions, licences and checksums in [vendor/README.md](vendor/README.md). Everything else is © 2026 Zer0 Software Studio Inc. The game is free software under the GNU GPL v3 or later; see [LICENSE](LICENSE). The piece pictures stay under CC BY 4.0.

## For developers
Static files, no build. Serve the folder and open `index.html`.

- `node tests/run.js`: rules, threat colours on set positions, engine start, stop and fallback (under 15 s, no dependencies).
- `node tests/play.js rules 4 games.jsonl`, then `python3 tests/check_games.py games.jsonl`: plays about 200 games and checks every position against python-chess (`pip install chess`). `strength` instead of `rules` plays the levels against each other.
- `JSDOM_PATH=<path to jsdom> node tests/page-smoke.js`: taps through the page in jsdom.
