// Plays many full games and writes every position the way the game sees it
// (legal moves, check, colours, result) for tests/check_games.py to verify.
// Run: node tests/play.js <rules|strength> <threads> <out.jsonl>
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const fs = require("fs");
const PLANS = {
  rules: [["random", "random", 90], ["beginner", "random", 15], ["random", "beginner", 15], ["beginner", "beginner", 20],
    ["easy", "random", 10], ["random", "easy", 10], ["easy", "beginner", 15], ["beginner", "easy", 15], ["easy", "easy", 8], ["normal", "random", 3], ["random", "normal", 3]],
  strength: [["normal", "easy", 8], ["easy", "normal", 8], ["easy", "beginner", 8], ["beginner", "easy", 8], ["hard", "normal", 3], ["normal", "hard", 3], ["master", "hard", 2], ["hard", "master", 2]]
};

if (isMainThread) {
  const [phase, threads, file] = [process.argv[2] || "rules", +process.argv[3] || 4, process.argv[4] || "games.jsonl"];
  const jobs = [];
  for (const [white, black, n] of PLANS[phase]) for (let i = 0; i < n; i++) jobs.push({ white, black });
  const weight = { random: 0, beginner: 1, easy: 2, normal: 3, hard: 4, master: 5 };
  jobs.sort((a, b) => weight[b.white] + weight[b.black] - weight[a.white] - weight[a.black]);
  fs.writeFileSync(file, "");
  let done = 0, live = threads;
  const total = jobs.length, t0 = Date.now();
  for (let i = 0; i < threads; i++) {
    const w = new Worker(__filename, { workerData: 1 });
    const give = () => w.postMessage(jobs.shift() || null);
    w.on("message", (g) => { fs.appendFileSync(file, JSON.stringify(g) + "\n"); done++; give(); });
    w.on("error", (e) => { console.log("CRASH " + e.stack); process.exitCode = 1; });
    w.on("exit", () => { if (--live === 0) { console.log(`${done}/${total} games in ${Math.round((Date.now() - t0) / 1000)} s -> ${file}`); if (done < total) process.exitCode = 1; } });
    give();
  }
} else {
  const { CH, ChessEngine, openEngine } = require("./load.js");
  const engine = ChessEngine(openEngine, () => {});
  const think = (moves, level) => new Promise((r) => engine.think(moves, CH.levelById(level), r));
  parentPort.on("message", async (job) => {
    if (!job) { engine.quit(); process.exit(0); }
    const ch = CH.replay([]), moves = [], plies = [], times = {};
    let over = null;
    for (;;) {
      const fen = ch.fen();
      plies.push({ fen, legal: CH.legalMoves(ch).map(CH.toUci).sort(), check: ch.inCheck(), w: CH.threatMap(ch, "w"), b: CH.threatMap(ch, "b") });
      if (ch.fen() !== fen) throw new Error("threatMap changed the game");
      over = CH.outcome(ch);
      if (over || moves.length >= 400) break;
      const level = ch.turn() === "w" ? job.white : job.black;
      const t = Date.now();
      let mv;
      if (level === "random") { const l = plies[plies.length - 1].legal; mv = l[Math.floor(Math.random() * l.length)]; }
      else mv = await think(moves, level);
      const x = times[level] || (times[level] = { n: 0, max: 0 });
      x.n++; x.max = Math.max(x.max, Date.now() - t);
      if (!CH.playUci(ch, mv)) throw new Error(`${level} played illegal ${mv} in ${fen}`);
      moves.push(mv);
    }
    parentPort.postMessage({ ...job, moves, over, times, plies });
  });
}
