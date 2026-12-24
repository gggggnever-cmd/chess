# Third-party code (unmodified)

The piece artwork is third-party too: see [art/README.md](../art/README.md).

- `chessjs/chess.js`: chess.js 1.4.0 by Jeff Hlywa, https://github.com/jhlywa/chess.js, BSD-2-Clause. File `dist/cjs/chess.js` from the npm package.
- `stockfish/`: Stockfish.js 19.0.2 (Stockfish 19 Lite), https://github.com/nmrugg/stockfish.js, GPL-3.0. Files `bin/stockfish-19-lite-single.js`, `bin/stockfish-19-lite-single.wasm` and `bin/stockfish-19-asm.js` from the npm package. Source code for the engine: the v19.0.2 release at that address, based on https://github.com/official-stockfish/Stockfish.

SHA-256:
```
ccf63ba6a6023ccebc8c110361361b8e14f85d40b556eff387baa8ede4fdd21f  vendor/chessjs/chess.js
a8ba9b24a00ec18e4b344cb9764da426869b000d995a51a7b6ae15a12b3badb5  vendor/stockfish/stockfish-19-asm.js
2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c  vendor/stockfish/stockfish-19-lite-single.js
ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de  vendor/stockfish/stockfish-19-lite-single.wasm
```
