// Loads the game files the way the page does (plain scripts, one global scope),
// and opens the vendored Stockfish as a child process for the engine tests.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), { spawn } = require("child_process");
const root = path.join(__dirname, "..");
const ctx = vm.createContext({ console, Math, Date, setTimeout, clearTimeout, crypto: globalThis.crypto });
for (const f of ["src/exports-shim.js", "vendor/chessjs/chess.js", "src/game.js", "src/engine.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
}
const get = (name) => vm.runInContext(name, ctx);

function openEngine(kind, onLine, onError) {
  const file = kind === "wasm" ? "stockfish-19-lite-single.js" : "stockfish-19-asm.js";
  const p = spawn(process.execPath, [path.join(root, "vendor/stockfish", file)], { stdio: ["pipe", "pipe", "ignore"] });
  let buf = "";
  p.stdout.on("data", (d) => {
    buf += d;
    const lines = buf.split("\n");
    buf = lines.pop();
    lines.forEach((l) => onLine(l.trim()));
  });
  p.on("error", onError);
  p.on("exit", onError);
  p.stdin.on("error", () => {});
  return { post: (t) => p.stdin.write(t + "\n"), kill: () => p.kill("SIGKILL") };
}

module.exports = { root, CH: get("CH"), Chess: get("Chess"), ChessEngine: get("ChessEngine"), openEngine };
