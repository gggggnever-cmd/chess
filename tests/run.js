// Node test runner: node tests/run.js  (no dependencies)
"use strict";
const { CH, Chess, ChessEngine, openEngine } = require("./load.js");

let failed = 0, passed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); }
}
const colours = (fen, side) => CH.threatMap(new Chess(fen), side);
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

// ---------- Rules ----------
console.log("Rules");
function perft(ch, d) {
  const ms = ch.moves({ verbose: true });
  if (d === 1) return ms.length;
  let n = 0;
  for (const m of ms) { ch.move(m); n += perft(ch, d - 1); ch.undo(); }
  return n;
}
{
  // Published perft counts (chessprogramming.org).
  check("perft 3 from the start = 8902", perft(new Chess(), 3) === 8902);
  check("perft 2 of the castling/en passant test position = 2039",
    perft(new Chess("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"), 2) === 2039);
  check("perft 3 of the rook endgame test position = 2812",
    perft(new Chess("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"), 3) === 2812);
  check("perft 2 of the promotion test position = 264",
    perft(new Chess("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1"), 2) === 264);
}
{
  const ch = CH.replay(["e2e4", "a7a6", "e4e5", "d7d5"]);
  check("en passant is offered", CH.legalMovesFrom(ch, "e5").some((m) => m.to === "d6"));
  check("en passant plays and removes the pawn", !!CH.playUci(ch, "e5d6") && !ch.get("d5"));
}
{
  const ch = new Chess("k7/4P3/8/8/8/8/8/K7 w - - 0 1");
  check("promotion without a piece is refused", CH.playUci(ch, "e7e8") === null);
  check("promotion to a knight works", CH.playUci(ch, "e7e8n") && ch.get("e8").type === "n");
  const c2 = CH.replay([]);
  check("promotion letter on a normal move is refused, board unchanged", CH.playUci(c2, "e2e4q") === null && c2.history().length === 0);
  check("nonsense moves are refused", [null, "", "e2", "e2e5", "z9z9", "(none)"].every((m) => CH.playUci(c2, m) === null));
}
{
  const end = (fen) => CH.outcome(new Chess(fen));
  let o = CH.outcome(CH.replay(["f2f3", "e7e5", "g2g4", "d8h4"]));
  check("fool's mate: Black wins by checkmate", o && o.winner === "b" && o.reason === "checkmate", o);
  o = end("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
  check("stalemate is a draw", o && o.winner === null && /stalemate/.test(o.reason), o);
  o = end("7k/8/6K1/8/8/8/8/6B1 w - - 0 1");
  check("king and bishop against king is a draw", o && o.winner === null, o);
  o = end("7k/8/6K1/8/8/8/8/6R1 w - - 100 90");
  check("50-move draw", o && o.winner === null && /50/.test(o.reason), o);
  const shuffle = ["g1f3", "g8f6", "f3g1", "f6g8"];
  o = CH.outcome(CH.replay([...shuffle, ...shuffle]));
  check("same position three times is a draw", o && o.winner === null && /three/.test(o.reason), o);
  check("twice is not", CH.outcome(CH.replay(shuffle)) === null);
  check("start position is not over", CH.outcome(CH.replay([])) === null);
}

// ---------- Threat colours ----------
console.log("Threat colours");
const T = (name, fen, side, want) => { const got = colours(fen, side); check(name, same(got, want), got); };
T("start position has no colours", undefined, "w", {});
T("undefended attacked rook is red", "4k3/8/8/2r5/8/8/2R5/4K3 w - - 0 1", "w", { c2: "red" });
T("defended attacked rook is yellow", "4k3/8/8/2r5/8/1P6/2R5/1K6 w - - 0 1", "w", { c2: "yellow" });
T("works when the other side is to move", "4k3/8/8/2r5/8/8/2R5/4K3 b - - 0 1", "w", { c2: "red" });
T("the computer's pieces can be coloured too", "4k3/8/8/2r5/8/8/2R5/4K3 w - - 0 1", "b", { c5: "red" });
T("yellow even when the trade loses material (queen for a pawn)", "4k3/8/8/2p5/3Q4/4P3/8/4K3 w - - 0 1", "w", { d4: "yellow" });
T("pinned attacker does not threaten", "4k3/8/8/4r1N1/8/8/4R3/4K3 w - - 0 1", "w", { e2: "yellow" });
T("pinned defender does not protect", "k3r1r1/8/8/8/8/6B1/4N3/4K3 w - - 0 1", "w", { g3: "red", e2: "yellow" });
T("the same defender protects when it isn't pinned", "k5r1/8/8/8/8/6B1/4N3/4K3 w - - 0 1", "w", { g3: "yellow" });
T("king in check is red", "4k3/8/8/8/8/8/4q3/4K3 w - - 0 1", "w", { e1: "red" });
T("king may take back when the square is safe", "4k3/8/8/8/8/8/4P3/4K2r w - - 0 1", "w", { e1: "red" });
T("king protects a neighbour from one attacker", "4k3/4r3/8/8/8/8/4P3/4K3 w - - 0 1", "w", { e2: "yellow" });
T("king can't take back into another attacker", "4k3/4r3/8/8/8/8/4P2r/4K3 w - - 0 1", "w", { e2: "red" });
T("two attackers behind each other: queue on one file", "4q3/4r3/k7/8/8/8/4P3/4K3 w - - 0 1", "w", { e2: "red" });
T("a queen lined up behind a rook protects through it once it moves", "4k3/8/8/2r5/8/8/2R5/2Q1K3 w - - 0 1", "w", { c2: "yellow" });
T("king can't capture a protected piece", "8/8/8/8/8/4k3/4P3/3K4 w - - 0 1", "w", {});
T("king captures an unprotected piece", "8/8/8/8/8/4k3/4P3/K7 w - - 0 1", "w", { e2: "red" });
T("promotion capture threatens the rook", "7k/8/8/8/8/8/6p1/K4R2 b - - 0 1", "w", { f1: "red" });
{
  let ch = CH.replay(["e2e4", "a7a6", "e4e5", "d7d5"]);
  check("en passant: pawn that can be taken in passing and retaken is yellow", CH.threatMap(ch, "b").d5 === "yellow", CH.threatMap(ch, "b"));
  ch = new Chess("4k3/8/8/8/4p3/8/3P4/4K3 w - - 0 1");
  CH.playUci(ch, "d2d4");
  check("en passant: no way to take back is red", CH.threatMap(ch, "w").d4 === "red", CH.threatMap(ch, "w"));
  ch.move("Kd7");
  check("en passant: the chance passes after one move", CH.threatMap(ch, "w").d4 === undefined);
}
{
  const ch = CH.replay(["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"]);
  const before = ch.fen(), n = ch.history().length;
  CH.threatMap(ch, "w"); CH.threatMap(ch, "b");
  check("threatMap leaves the game unchanged", ch.fen() === before && ch.history().length === n);
}

// ---------- Engine ----------
(async () => {
  console.log("Engine");
  const states = [];
  let broken = [];
  const open = (kind, line, err) => {
    if (broken.includes(kind)) { setTimeout(err, 10); return { post() {}, kill() {} }; }
    return openEngine(kind, line, err);
  };
  const think = (e, moves, level, fen) => new Promise((r) => { const t = Date.now(); e.think(moves, CH.levelById(level), (m) => r({ m, ms: Date.now() - t }), fen); });
  let e = ChessEngine(open, (s) => states.push(s));
  const mid = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"];
  await think(e, mid, "beginner");
  check("engine reports loading, then ready", states.join() === "loading,ready", states);
  for (const l of CH.LEVELS) {
    const r = await think(e, mid, l.id);
    check(`${l.name} answers with a legal move in ${r.ms} ms`, !!CH.playUci(CH.replay(mid), r.m) && r.ms < 4000, r);
  }
  const mate = await think(e, [], "master", "6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1");
  check("Master finds mate in one", mate.m === "d1d8", mate);
  const onlyMove = await think(e, [], "beginner", "7k/8/8/8/8/8/6q1/7K w - - 0 1");
  check("Beginner answers when there is one legal move", onlyMove.m === "h1g2", onlyMove);
  // Undo while the computer is thinking: the old answer must never arrive.
  let stale = false;
  e.think(mid, CH.levelById("master"), () => { stale = true; });
  await new Promise((r) => setTimeout(r, 300));
  const t0 = Date.now();
  const after = await think(e, ["d2d4"], "beginner");
  check(`a dropped search stops quickly and stays silent (${Date.now() - t0} ms)`, !stale && Date.now() - t0 < 1500 && !!CH.playUci(CH.replay(["d2d4"]), after.m), after);
  e.think(mid, CH.levelById("master"), () => { stale = true; });
  e.cancel();
  await new Promise((r) => setTimeout(r, 600));
  check("cancel before the first answer stays silent", !stale);
  e.quit();

  broken = ["wasm"];
  e = ChessEngine(open, () => {});
  const asm = await think(e, mid, "normal");
  check(`falls back to the plain JavaScript engine (${asm.ms} ms with loading)`, e.kind() === "asm" && !!CH.playUci(CH.replay(mid), asm.m), asm);
  e.quit();

  broken = ["wasm", "asm"];
  states.length = 0;
  e = ChessEngine(open, (s) => states.push(s));
  const p = think(e, mid, "beginner");
  await new Promise((r) => setTimeout(r, 200));
  check("says so when no engine loads", states[states.length - 1] === "failed", states);
  broken = [];
  e.retry();
  const again = await p;
  check("Try again loads the engine and plays the waiting move", !!CH.playUci(CH.replay(mid), again.m), again);
  e.quit();

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
