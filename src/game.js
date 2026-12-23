/*
 * game.js - rules helpers and threat colouring on top of chess.js.
 * Copyright (C) 2026 Zer0 Software Studio Inc.
 * Licensed under the GNU General Public License v3.0 or later (see LICENSE).
 *
 * Plain script (no modules) so the same file runs in the page and in the
 * Node tests. Needs src/exports-shim.js and vendor/chessjs/chess.js first.
 * Moves are stored as text like "e2e4" or "e7e8q" (the engine's format).
 */
"use strict";

var CH = (function () {
  function other(side) { return side === "w" ? "b" : "w"; }

  function toUci(m) { return m.from + m.to + (m.promotion || ""); }

  // Plays a move given as text. Returns the chess.js move, or null if illegal.
  function playUci(ch, uci) {
    if (typeof uci !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
    try {
      var m = ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (toUci(m) === uci) return m;
      ch.undo(); // e.g. a promotion letter on a move that isn't one
      return null;
    } catch (e) { return null; }
  }

  // Replay a game from its start position and move list.
  function replay(moves, fen) {
    var ch = fen ? new Chess(fen) : new Chess();
    for (var i = 0; i < moves.length; i++) {
      if (!playUci(ch, moves[i])) throw new Error("Illegal move in history at ply " + i);
    }
    return ch;
  }

  function legalMoves(ch) { return ch.moves({ verbose: true }); }
  function legalMovesFrom(ch, sq) { return ch.moves({ square: sq, verbose: true }); }

  function kingInCheck(ch, side) {
    var k = ch.findPiece({ type: "k", color: side })[0];
    return !!k && ch.isAttacked(k, other(side));
  }

  /*
   * Moves the piece on `from` to `to` on board `b`, taking whatever stands on
   * `victim` (the same square, except for en passant), and runs `then` if the
   * capture is legal (the mover's own king isn't left in check). Puts the
   * board back afterwards.
   */
  function withCapture(b, from, to, victim, then) {
    var piece = b.remove(from), taken = b.remove(victim);
    b.put(piece, to);
    var result = kingInCheck(b, piece.color) ? undefined : then();
    b.remove(to);
    b.put(taken, victim);
    b.put(piece, from);
    return result;
  }

  // Can `side` legally take back on `sq`?
  function canRetake(b, sq, side) {
    return b.attackers(sq, side).some(function (from) {
      return withCapture(b, from, sq, sq, function () { return true; }) === true;
    });
  }

  /*
   * Threat colours, GG's rule:
   *   a piece the other side can take right now  -> "red"
   *   ...but if every way of taking it can be answered by taking back
   *      on that square                          -> "yellow" (protected)
   *   otherwise                                  -> no colour
   * Only fully legal moves count (a pinned attacker or pinned defender
   * doesn't count). The king is red when it is in check; it is never
   * "protected". A pawn that can be taken en passant counts as attacked, and
   * taking back means taking the pawn that captured it.
   * Returns { square: "red" | "yellow" } for `side`'s pieces.
   */
  function threatMap(ch, side) {
    var out = {}, opp = other(side);
    var parts = ch.fen().split(" ");
    var b = new Chess(ch.fen(), { skipValidation: true });
    // En passant is only possible when it really is the other side's turn.
    var ep = parts[1] === opp && parts[3] !== "-" ? parts[3] : null;
    ch.board().forEach(function (row) {
      row.forEach(function (p) {
        if (!p || p.color !== side) return;
        if (p.type === "k") {
          if (b.isAttacked(p.square, opp)) out[p.square] = "red";
          return;
        }
        var attacked = false, safe = true;
        function tryCapture(from, to) {
          var back = withCapture(b, from, to, p.square, function () { return canRetake(b, to, side); });
          if (back === undefined) return; // illegal for the attacker
          attacked = true;
          if (!back) safe = false;
        }
        b.attackers(p.square, opp).forEach(function (from) { tryCapture(from, p.square); });
        if (ep && p.type === "p" && p.square[0] === ep[0] && p.square[1] === (side === "w" ? "4" : "5")) {
          b.attackers(ep, opp).forEach(function (from) {
            if (b.get(from).type === "p") tryCapture(from, ep);
          });
        }
        if (attacked) out[p.square] = safe ? "yellow" : "red";
      });
    });
    return out;
  }

  // Game result, or null while the game is on. winner: "w", "b" or null (draw).
  function outcome(ch) {
    if (ch.isCheckmate()) return { winner: other(ch.turn()), reason: "checkmate" };
    if (ch.isStalemate()) return { winner: null, reason: "stalemate: no legal move, and not in check" };
    if (ch.isInsufficientMaterial()) return { winner: null, reason: "too few pieces left to checkmate" };
    if (ch.isThreefoldRepetition()) return { winner: null, reason: "the same position three times" };
    if (ch.isDrawByFiftyMoves()) return { winner: null, reason: "50 moves each without a capture or pawn move" };
    return null;
  }

  /*
   * Computer levels. Stockfish at its weakest still beats many casual players,
   * so the three lower levels look a few moves deep at every legal move and then
   * pick one with some luck: `slip` is how many hundredths of a pawn a move can
   * lose and still be a likely pick. Hard uses Stockfish's own strength limit
   * (`elo`, only a rough scale at these short times); Master has no limit.
   * Set by playing the levels against each other (HANDOFF.md, 2026-12-23).
   */
  var LEVELS = [
    { id: "beginner", name: "Beginner", depth: 2, slip: 170, movetime: 1500 },
    { id: "easy", name: "Easy", depth: 3, slip: 90, movetime: 1500 },
    { id: "normal", name: "Normal", depth: 4, slip: 60, movetime: 1500 },
    { id: "hard", name: "Hard", elo: 2400, movetime: 800 },
    { id: "master", name: "Master", movetime: 2500 }
  ];

  function levelById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[2];
  }

  return {
    LEVELS: LEVELS,
    levelById: levelById,
    other: other,
    toUci: toUci,
    playUci: playUci,
    replay: replay,
    legalMoves: legalMoves,
    legalMovesFrom: legalMovesFrom,
    threatMap: threatMap,
    outcome: outcome
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = CH;
