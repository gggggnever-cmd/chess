/*
 * engine.js - talks to Stockfish over UCI, one search at a time.
 * Copyright (C) 2026 Zer0 Software Studio Inc. GPL-3.0-or-later.
 *
 * ChessEngine(open, onState) where
 *   open(kind, onLine, onError) starts an engine ("wasm" or "asm") and returns
 *     { post(text), kill() }. The page opens a Web Worker, the tests a process.
 *   onState("loading" | "ready" | "failed") is told when that changes.
 * If the fast WebAssembly engine can't start, the slower plain JavaScript
 * build of the same engine takes over.
 */
"use strict";

function ChessEngine(open, onState) {
  var KINDS = ["wasm", "asm"];
  var LOAD_MS = 45000, SPARE_MS = 12000;
  var kind = 0, proc = null, gen = 0, ready = false, failed = false, retried = false;
  var current = null; // search running in the engine
  var next = null;    // search waiting to start
  var timer = 0;

  function watch(ms) { clearTimeout(timer); timer = setTimeout(function () { broke(true); }, ms); }

  function start() {
    var g = ++gen;
    ready = false; failed = false;
    onState("loading");
    watch(LOAD_MS);
    try {
      proc = open(KINDS[kind], function (line) { if (g === gen) onLine(String(line)); },
        function () { if (g === gen) broke(false); });
      proc.post("uci");
    } catch (e) { broke(false); }
  }

  // The engine died, never loaded or stopped answering.
  function broke(timedOut) {
    clearTimeout(timer);
    gen++;
    if (proc) { try { proc.kill(); } catch (e) { /* already gone */ } }
    proc = null;
    if (!next && current && !current.dropped) next = current;
    current = null;
    // A phone asleep or a slow connection can make a healthy engine look stuck:
    // give the same one more go before moving to the slower one.
    if (timedOut && !retried) retried = true;
    else { kind++; retried = false; }
    ready = false;
    if (kind >= KINDS.length) { kind = 0; failed = true; onState("failed"); return; }
    start();
  }

  function onLine(line) {
    if (line === "uciok") { proc.post("isready"); return; }
    if (line === "readyok") {
      if (ready) return;
      ready = true;
      clearTimeout(timer);
      onState("ready");
      pump();
      return;
    }
    if (!current) return;
    if (line.indexOf("info ") === 0) { readInfo(line); return; }
    var m = /^bestmove (\S+)/.exec(line);
    if (!m) return;
    clearTimeout(timer);
    var job = current;
    current = null;
    retried = false;
    if (!job.dropped) job.done(job.level.slip ? pick(job, m[1]) : m[1]);
    pump();
  }

  function readInfo(line) {
    var m = / depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+) .*? pv (\S+)/.exec(line);
    if (!m || / (lower|upper)bound /.test(line)) return;
    var v = +m[4];
    var score = m[3] === "cp" ? v : (v > 0 ? 10000 - v : -10000 - v);
    var d = current.lines[m[1]] || (current.lines[m[1]] = {});
    d[m[2]] = { move: m[5], score: score };
  }

  // The lower levels: choose among all moves, better ones more often.
  function pick(job, best) {
    var list = [];
    Object.keys(job.lines).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) {
      var l = Object.keys(job.lines[d]).map(function (k) { return job.lines[d][k]; });
      if (l.length >= list.length) list = l; // deepest look that covers every move
    });
    if (list.length < 2) return best;
    var top = Math.max.apply(null, list.map(function (x) { return x.score; }));
    var total = 0;
    list.forEach(function (x) { total += (x.w = Math.exp((x.score - top) / job.level.slip)); });
    var r = Math.random() * total;
    for (var i = 0; i < list.length; i++) { r -= list[i].w; if (r <= 0) return list[i].move; }
    return best;
  }

  function pump() {
    if (!ready || current || !next) return;
    var job = current = next, lv = job.level;
    next = null;
    job.lines = {};
    if (job.moves.length < 2) proc.post("ucinewgame");
    proc.post("setoption name MultiPV value " + (lv.slip ? 256 : 1));
    proc.post("setoption name UCI_LimitStrength value " + (lv.elo ? "true" : "false"));
    if (lv.elo) proc.post("setoption name UCI_Elo value " + lv.elo);
    proc.post("position " + (job.fen ? "fen " + job.fen : "startpos") +
      (job.moves.length ? " moves " + job.moves.join(" ") : ""));
    proc.post("go movetime " + lv.movetime + (lv.depth ? " depth " + lv.depth : ""));
    watch(lv.movetime + SPARE_MS);
  }

  function drop() {
    next = null;
    if (current && !current.dropped) { current.dropped = true; proc.post("stop"); }
  }

  return {
    // Search for a move; an earlier search that hasn't answered is dropped.
    think: function (moves, level, done, fen) {
      drop();
      next = { moves: moves.slice(), level: level, done: done, fen: fen };
      if (!proc) start(); // first move, or another go after a failure
      else pump();
    },
    cancel: drop,
    load: function () { if (!proc && !failed) start(); },
    retry: function () { if (failed) start(); },
    kind: function () { return KINDS[kind]; },
    quit: function () { clearTimeout(timer); gen++; if (proc) proc.kill(); proc = null; }
  };
}

if (typeof module !== "undefined" && module.exports) module.exports = ChessEngine;
