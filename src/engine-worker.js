/*
 * engine-worker.js - starts the WebAssembly Stockfish in a Web Worker.
 * Copyright (C) 2026 Zer0 Software Studio Inc. GPL-3.0-or-later.
 *
 * Stockfish.js reports a failed download or compile only as an unhandled
 * promise rejection, which a page never hears about. Turning it into an error
 * lets the game switch to the fallback engine at once. The address of the
 * .wasm file comes after the # in this worker's address.
 */
"use strict";
self.addEventListener("unhandledrejection", function (e) {
  setTimeout(function () { throw e.reason || new Error("engine failed to load"); }, 0);
});
importScripts("../vendor/stockfish/stockfish-19-lite-single.js");
