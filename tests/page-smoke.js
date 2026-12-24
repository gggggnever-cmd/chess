// Page-level test in jsdom: runs index.html's scripts, taps pieces, lets Stockfish answer.
// Run: JSDOM_PATH=/path/to/node_modules/jsdom node tests/page-smoke.js   (jsdom isn't a dependency of the game)
"use strict";
const { JSDOM } = require(process.env.JSDOM_PATH || "jsdom");
const fs = require("fs"), path = require("path");
const { root, openEngine, CH } = require("./load.js");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
  .replace(/<script src="([^"]+)"><\/script>/g, (m, src) => `<script>${fs.readFileSync(path.join(root, src), "utf8").replace(/<\/script>/g, "<\\/script>")}</script>`)
  .replace(/<link rel="stylesheet"[^>]+>/g, "");

const ok = (name, c, x) => { console.log((c ? "  ok   " : "  FAIL ") + name + (c ? "" : "  -> " + JSON.stringify(x))); if (!c) process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One page: `broken` engines fail to load; `saved` is an earlier game in localStorage.
function open({ saved, broken = [] } = {}) {
  const errors = [], workers = [];
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.test/",
    beforeParse(w) {
      if (saved) w.localStorage.setItem("chess.v1", typeof saved === "string" ? saved : JSON.stringify(saved));
      w.matchMedia = () => ({ matches: false });
      w.Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400 });
      w.addEventListener("error", (e) => errors.push(e.message));
      // A Worker with the real engine behind it.
      w.Worker = class {
        constructor(url) {
          const kind = /-asm\.js$/.test(url) ? "asm" : "wasm";
          workers.push(url);
          const file = path.join(root, new w.URL(url, "https://example.test/").pathname);
          const wasm = decodeURIComponent(url.split("#")[1] || "").replace("https://example.test/", root + "/");
          if (!fs.existsSync(file) || (wasm && !fs.existsSync(wasm)) || broken.includes(kind)) { setTimeout(() => this.onerror({ preventDefault() {} }), 20); this.p = { post() {}, kill() {} }; return; }
          this.p = openEngine(kind, (l) => this.onmessage && this.onmessage({ data: l }), () => {});
        }
        postMessage(t) { this.p.post(t); }
        terminate() { this.p.kill(); }
      };
    } });
  const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
  const save = () => JSON.parse(w.localStorage.getItem("chess.v1"));
  const flipped = () => save() && save().human === "b";
  const page = { w, d, $, errors, workers, save, status: () => $("status").textContent,
    tap(sq) {
      let c = "abcdefgh".indexOf(sq[0]), r = 8 - +sq[1];
      if (flipped()) { c = 7 - c; r = 7 - r; }
      $("board").dispatchEvent(new w.MouseEvent("click", { bubbles: true, clientX: c * 50 + 25, clientY: r * 50 + 25 }));
    },
    key(k) { $("board").dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true })); },
    async reply() { for (let i = 0; i < 100 && /thinking|Loading/i.test(page.status()); i++) await sleep(60); },
    piece: (sq) => d.querySelector(`.pc[data-sq="${sq}"]`), count: (s) => d.querySelectorAll(s).length };
  return page;
}

(async () => {
  let p = open();
  await sleep(100);
  ok("no script errors on load", !p.errors.length, p.errors);
  ok("32 pieces drawn, all with art", p.count(".pc") === 32 && p.count(".pc .man") === 32);
  ok("status says your move", p.status() === "Your move", p.status());
  ok("5 strength buttons, Normal picked", p.count("#levels button") === 5 && p.d.querySelector('#levels [aria-pressed="true"]').textContent === "Normal");
  ok("undo is off before the first move", p.$("undo").disabled);
  ok("White's corner a1 is bottom left", /left:6.25%;top:93.75%/.test(p.piece("a1").getAttribute("style").replace(/\s/g, "")), p.piece("a1").getAttribute("style"));
  p.tap("e7"); ok("the computer's pieces can't be picked", p.count(".mark.sel") === 0);
  p.tap("g1");
  ok("tapping the knight shows its two moves", p.count(".mark.sel") === 1 && p.count(".hint") === 2);
  p.tap("g5"); ok("tapping elsewhere lets go", p.count(".mark.sel") === 0 && p.save() === null);
  p.tap("e2"); p.tap("e4");
  ok("move made, computer's turn", /thinking|Loading/.test(p.status()), p.status());
  await p.reply();
  ok("computer replied", /Your move \(move 2\)/.test(p.status()) && p.save().moves.length === 2, p.status());
  ok("the reply is read out", /^Computer: \w+ [a-h]\d to [a-h]\d/.test(p.$("say").textContent), p.$("say").textContent);
  p.key("ArrowUp"); p.key("ArrowUp"); p.key("ArrowLeft"); p.key("Enter");
  ok("keyboard picks a piece", p.count(".cursor") === 1 && p.count(".mark.sel") === 1);
  ok("keyboard marker is read out", /White pawn d2|^d2/.test(p.$("say").textContent), p.$("say").textContent);
  p.key("Escape");
  p.tap("g1");
  p.d.querySelector('.hint').click();
  ok("a hint dot can be pressed directly", p.save().moves.length === 3, p.save());
  p.$("undo").click();
  // Undo during the computer's turn
  p.tap("d2"); p.tap("d3");
  p.$("undo").click();
  ok("undo while the computer thinks takes back only that move", p.save().moves.length === 2 && /Took back your last move/.test(p.status()), p.status());
  await sleep(1200);
  ok("no late reply after undo", p.save().moves.length === 2, p.save());
  // New game needs a second tap in a game
  p.$("newGame").click();
  ok("first New game tap only asks", /Tap again/.test(p.$("newGame").textContent) && p.save().moves.length === 2);
  p.$("undo").click();
  ok("undo to the start", p.save().moves.length === 0 && /Took back your first move/.test(p.status()));
  p.d.querySelector('[data-side="b"]').click();
  await sleep(20); await p.reply();
  ok("as Black the computer opens", p.save().human === "b" && p.save().moves.length === 1 && /Your move/.test(p.status()), p.save());
  ok("board turned: h8 is bottom left", /left:6.25%;top:93.75%/.test(p.piece("h8").getAttribute("style").replace(/\s/g, "")));
  ok("undo is off when only the computer has moved", p.$("undo").disabled);
  p.d.querySelector('[data-level="beginner"]').click();
  p.tap("e7"); p.tap("e5"); await p.reply();
  ok("Black can move and gets an answer", p.save().moves.length === 3 && p.save().level === "beginner", p.save());
  p.d.querySelector('[data-side="b"]').click();
  ok("tapping your current side changes nothing", p.save().moves.length === 3);
  ok("no errors so far", !p.errors.length, p.errors);

  // Colours and the switch, on a saved game: 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6
  const spanish = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"];
  p = open({ saved: { moves: spanish, human: "w", level: "easy", showAi: false } });
  await sleep(50);
  const want = CH.threatMap(CH.replay(spanish), "w");
  ok("saved game comes back", p.save().moves.length === 6 && /move 4/.test(p.status()), p.status());
  ok("bishop on b5 is red, only White's pieces coloured", p.piece("b5").classList.contains("threat-red") && p.count(".b[class*=threat]") === 0 && p.count("[class*=threat-]") === Object.keys(want).length, want);
  ok("colour is in the label too", /can be taken/.test(p.piece("b5").getAttribute("aria-label")));
  p.$("showAi").click();
  ok("switch colours the computer's pieces", p.count(".pc.b[class*=threat]") >= 2);
  // castling moves both pieces
  p.tap("e1"); p.tap("g1");
  ok("castling moves king and rook", p.piece("g1").innerHTML && p.piece("f1") && !p.piece("h1") && !p.piece("e1"));
  await p.reply();

  // Promotion
  const promo = ["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "c8b7", "a6b7", "b8c6"];
  p = open({ saved: { moves: promo, human: "w", level: "beginner" } });
  await sleep(50);
  p.tap("b7"); p.tap("a8");
  ok("promotion asks which piece", !p.$("promo").hidden && p.count("#promoPick button") === 4 && p.save().moves.length === 8);
  p.$("promo").click();
  ok("tapping outside cancels it", p.$("promo").hidden && p.save().moves.length === 8);
  p.tap("b7"); p.tap("a8");
  p.d.body.dispatchEvent(new p.w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  ok("Escape cancels it too", p.$("promo").hidden && p.count(".mark.sel") === 0);
  p.tap("b7"); p.tap("a8");
  ok("asks again", !p.$("promo").hidden);
  p.d.querySelector('#promoPick [data-piece="n"]').click();
  ok("promotes to the chosen piece", p.save().moves[8] === "b7a8n" && /knight/.test(p.piece("a8").getAttribute("aria-label")), p.save());
  await p.reply();

  // End of game
  p = open({ saved: { moves: ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6"], human: "w", level: "easy" } });
  await sleep(50);
  p.tap("h5"); p.tap("f7");
  ok("checkmate shows You win", !p.$("result").hidden && p.$("resultTitle").textContent === "You win!" && /checkmate/.test(p.$("resultWhy").textContent));
  p.$("result").click();
  ok("the card can be closed to see the board", p.$("result").hidden && p.status() === "You win");
  p.$("undo").click();
  ok("undo works after the game ends", p.save().moves.length === 6 && /Your move/.test(p.status()));
  p.tap("h5"); p.tap("f7"); p.$("resultNew").click();
  ok("New game from the card", p.save().moves.length === 0 && p.$("result").hidden);

  // Bad saves and broken engines
  p = open({ saved: "{nonsense" });
  await sleep(30);
  ok("a damaged save starts a fresh game", p.count(".pc") === 32 && !p.errors.length, p.errors);
  p = open({ saved: { moves: ["e2e5"], human: "w" } });
  await sleep(30);
  ok("an illegal save starts a fresh game", p.count(".pc") === 32 && p.status() === "Your move", p.status());
  p = open({ broken: ["wasm"] });
  p.tap("e2"); p.tap("e4"); await p.reply();
  ok("plays on with the fallback engine", p.workers.length === 2 && p.save().moves.length === 2, p.workers);
  p = open({ broken: ["wasm", "asm"] });
  p.tap("e2"); p.tap("e4"); await sleep(200);
  ok("says when the computer player can't load and offers a retry", /couldn't load/.test(p.status()) && !p.$("retry").hidden, p.status());
  p.$("undo").click(); await sleep(20);
  ok("undo still works then", p.save().moves.length === 0 && p.$("retry").hidden);
  ok("no errors at the end", !p.errors.length, p.errors);

  const files = [...fs.readFileSync(path.join(root, "sw.js"), "utf8").match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  ok("every offline file exists", files.every((f) => fs.existsSync(path.join(root, f))), files);
  const used = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/(?:src|href)="((?:src|vendor|icons|art)\/[^"]+)"/g)].map((m) => m[1]);
  ok("every page file is kept for offline play", used.every((f) => files.includes(f)), used.filter((f) => !files.includes(f)));
  process.exit(process.exitCode || 0);
})();
