/*
 * app.js - board, touch input, AI turns and threat colours.
 * Copyright (C) 2026 Zer0 Software Studio Inc. GPL-3.0-or-later.
 */
"use strict";
{
  const NAMES = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
  const STORE = "chess.v1";
  const FILES = "abcdefgh";
  const $ = (id) => document.getElementById(id);
  const boardEl = $("board"), piecesEl = $("pieces"), statusEl = $("status");

  // ---- state ----
  let state = { moves: [], human: "w", level: "normal", showAi: false };
  let ch = CH.replay([]);
  let selected = "";        // selected square, e.g. "e2"
  let cursor = "";          // keyboard marker
  let promoting = null;     // { from, to } while the player picks a promotion piece
  let thinking = false;
  let engineState = "loading";
  let over = null;          // outcome or null
  let slides = [];          // [from, to] pairs to animate on the next render
  let resultHidden = false; // player closed the result card to look at the board
  let note = "";            // one-off message shown in the status line
  let confirmUntil = 0;     // New game / side change asks for a second tap during a game
  let confirmWhat = "";
  let lastMoveAt = 0;
  let turnId = 0;           // changes whenever a pending computer reply goes stale

  const say = (text) => { $("say").textContent = text; }; // for screen readers
  const sideAt = (ply) => (ply % 2 ? "b" : "w");
  const humanMoved = () => state.moves.some((_, i) => sideAt(i) === state.human);

  function load(saved) {
    try {
      const s = saved && saved.moves ? saved : JSON.parse(localStorage.getItem(STORE) || "null");
      if (s && Array.isArray(s.moves)) {
        const c = CH.replay(s.moves);
        state = { moves: s.moves.slice(), human: s.human === "b" ? "b" : "w",
          level: CH.levelById(s.level).id, showAi: !!s.showAi };
        ch = c;
      }
    } catch (e) { /* bad or missing save: start fresh */ }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* storage off */ }
  }

  // ---- engine: Stockfish in a Web Worker ----
  const engine = ChessEngine((kind, onLine, onError) => {
    const at = (f) => new URL("vendor/stockfish/" + f, document.baseURI).href;
    const w = new Worker(kind === "wasm" ? "src/engine-worker.js#" + encodeURIComponent(at("stockfish-19-lite-single.wasm"))
      : at("stockfish-19-asm.js"));
    w.onmessage = (e) => onLine(e.data);
    w.onerror = (e) => { e.preventDefault(); onError(); };
    return { post: (t) => w.postMessage(t), kill: () => w.terminate() };
  }, (s) => { engineState = s; if (thinking || s === "failed") render(); });

  function stopEngine() {
    turnId++;
    thinking = false;
    engine.cancel();
  }
  function runEngine() {
    const id = ++turnId;
    thinking = true;
    engine.think(state.moves, CH.levelById(state.level), (uci) => {
      // Let the player's own move finish sliding before the reply.
      setTimeout(() => {
        if (id !== turnId) return;
        thinking = false;
        if (play(uci)) {
          const m = ch.history({ verbose: true }).pop();
          say(`Computer: ${NAMES[m.piece]} ${m.from} to ${m.to}${m.captured ? ", takes " + NAMES[m.captured] : ""}`);
        } else {
          // Should not happen; play any legal move rather than freeze.
          const any = CH.legalMoves(ch)[0];
          if (any) play(CH.toUci(any)); else render();
        }
      }, Math.max(0, 450 - (Date.now() - lastMoveAt)));
    });
  }

  // ---- moves ----
  function play(uci) {
    const m = CH.playUci(ch, uci);
    if (!m) return false;
    state.moves.push(uci);
    lastMoveAt = Date.now();
    selected = ""; promoting = null;
    slides = [[m.from, m.to]];
    if (m.isKingsideCastle()) slides.push(["h" + m.from[1], "f" + m.from[1]]);
    if (m.isQueensideCastle()) slides.push(["a" + m.from[1], "d" + m.from[1]]);
    save();
    nextTurn();
    render();
    return true;
  }

  function nextTurn() {
    over = CH.outcome(ch);
    if (!over && ch.turn() !== state.human && !thinking) runEngine();
  }

  function reset() { selected = ""; promoting = null; over = null; slides = []; resultHidden = false; }

  function newGame(human) {
    stopEngine();
    if (human) state.human = human;
    state.moves = [];
    ch = CH.replay([]);
    reset();
    save();
    nextTurn();
    render();
  }

  function undo() {
    if (!humanMoved()) return;
    stopEngine();
    // Take back moves until one of the player's own moves is removed.
    let mover;
    do { mover = sideAt(state.moves.length - 1); state.moves.pop(); ch.undo(); } while (mover !== state.human);
    reset();
    note = state.moves.some((_, i) => sideAt(i) === state.human) ? "Took back your last move" : "Took back your first move";
    save();
    render();
  }

  // ---- input ----
  // Display position: col 0..7 left to right, row 0..7 top to bottom, player's side at the bottom.
  function toDisplay(sq) {
    const f = FILES.indexOf(sq[0]), r = 8 - +sq[1];
    return state.human === "w" ? { col: f, row: r } : { col: 7 - f, row: 7 - r };
  }
  function fromDisplay(col, row) {
    return state.human === "w" ? FILES[col] + (8 - row) : FILES[7 - col] + (row + 1);
  }
  function choose(sq) {
    if (over || thinking || promoting || ch.turn() !== state.human) return;
    const pc = ch.get(sq);
    if (pc && pc.color === state.human) {
      selected = selected === sq ? "" : sq;
      render();
      return;
    }
    if (!selected) return;
    const m = CH.legalMovesFrom(ch, selected).find((x) => x.to === sq);
    if (m && m.promotion) { promoting = { from: selected, to: sq }; render(); $("promoPick").firstChild.focus(); return; }
    if (m) { play(CH.toUci(m)); return; }
    selected = "";
    render();
  }
  boardEl.addEventListener("click", (e) => {
    const hit = e.target.closest("[data-sq]");
    if (hit) { cursor = ""; choose(hit.dataset.sq); return; }
    const r = boardEl.getBoundingClientRect();
    const col = Math.floor((e.clientX - r.left) / r.width * 8);
    const row = Math.floor((e.clientY - r.top) / r.height * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return;
    cursor = "";
    choose(fromDisplay(col, row));
  });
  boardEl.addEventListener("keydown", (e) => {
    if (e.target !== boardEl) return;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) {
      e.preventDefault();
      const d = cursor ? toDisplay(cursor) : { col: 4, row: 7 };
      if (cursor) { d.col = Math.min(7, Math.max(0, d.col + step[0])); d.row = Math.min(7, Math.max(0, d.row + step[1])); }
      cursor = fromDisplay(d.col, d.row);
      render();
      const el = piecesEl.querySelector(`.pc[data-sq="${cursor}"]`);
      say(el ? el.getAttribute("aria-label") : cursor + ", empty");
    } else if ((e.key === "Enter" || e.key === " ") && cursor) {
      e.preventDefault();
      choose(cursor);
    } else if (e.key === "Escape" && selected) { selected = ""; render(); }
  });

  // ---- drawing ----
  const pct = (d) => `left:${(d.col + 0.5) * 12.5}%;top:${(d.row + 0.5) * 12.5}%`;
  // One picture holds every piece: a column per kind, a row per colour (see art/README.md).
  const ROWS = ["w", "b", "wred", "wyellow", "bred", "byellow"];
  const art = (side, type, threat) =>
    `<span class="man" style="background-position:${"kqbnrp".indexOf(type) * 20}% ${ROWS.indexOf(side + (threat || "")) * 20}%"></span>`;

  function render() {
    const colours = CH.threatMap(ch, state.human);
    if (state.showAi) Object.assign(colours, CH.threatMap(ch, CH.other(state.human)));
    const hints = selected ? [...new Set(CH.legalMovesFrom(ch, selected).map((m) => m.to))] : [];
    const last = state.moves[state.moves.length - 1];
    const html = [];

    for (let i = 0; i < 8; i++) {
      const light = i % 2 === 0; // the corner square top left is light on both sides' view
      html.push(`<i class="file${light ? "" : " on-light"}" style="left:${i * 12.5}%" aria-hidden="true">${fromDisplay(i, 7)[0]}</i>`);
      html.push(`<i class="rank${light ? " on-light" : ""}" style="top:${i * 12.5}%" aria-hidden="true">${fromDisplay(0, i)[1]}</i>`);
    }
    if (last) for (const sq of [last.slice(0, 2), last.slice(2, 4)]) html.push(`<div class="mark" style="${pct(toDisplay(sq))}"></div>`);
    if (selected) html.push(`<div class="mark sel" style="${pct(toDisplay(selected))}"></div>`);
    for (const row of ch.board()) for (const p of row) {
      if (!p) continue;
      const colour = colours[p.square];
      const label = (p.color === "w" ? "White " : "Black ") + NAMES[p.type] + " " + p.square +
        (p.type === "k" && colour ? ", in check" : colour === "red" ? ", can be taken" : colour === "yellow" ? ", can be taken but protected" : "");
      html.push(`<div class="pc ${p.color}${colour ? " threat-" + colour : ""}" data-sq="${p.square}" role="${p.color === state.human ? "button" : "img"}" style="${pct(toDisplay(p.square))}" aria-label="${label}">${art(p.color, p.type, colour)}</div>`);
    }
    for (const sq of hints) {
      const cap = ch.get(sq) || (ch.get(selected).type === "p" && sq[0] !== selected[0]);
      html.push(`<div class="hint${cap ? " cap" : ""}" data-sq="${sq}" role="button" aria-label="${cap ? "Take on" : "Move to"} ${sq}" style="${pct(toDisplay(sq))}"></div>`);
    }
    if (cursor) html.push(`<div class="cursor" style="${pct(toDisplay(cursor))}"></div>`);
    piecesEl.innerHTML = html.join("");

    // Slide the piece that just moved from its old square.
    if (slides.length && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const cell = boardEl.clientWidth / 8;
      for (const [from, to] of slides) {
        const el = piecesEl.querySelector(`.pc[data-sq="${to}"]`);
        if (!el) continue;
        const a = toDisplay(from), b = toDisplay(to);
        el.classList.add("moving");
        el.style.transform = `translate(calc(-50% + ${(a.col - b.col) * cell}px), calc(-50% + ${(a.row - b.row) * cell}px))`;
        el.getBoundingClientRect();
        el.classList.remove("moving");
        el.style.transform = "";
      }
    }
    slides = [];

    // status line
    const failed = engineState === "failed" && !over;
    const inCheck = !over && ch.inCheck();
    const mine = ch.turn() === state.human;
    statusEl.classList.toggle("check", inCheck && mine);
    if (over) {
      statusEl.textContent = !over.winner ? "Draw" : over.winner === state.human ? "You win" : "The computer wins";
    } else if (failed && !mine) {
      statusEl.textContent = "The computer player couldn't load. Check your connection.";
    } else if (!mine) {
      statusEl.textContent = engineState === "loading" ? "Loading the computer player…" : "Computer is thinking…";
    } else {
      const n = Math.floor(state.moves.length / 2) + 1;
      statusEl.textContent = (note ? note + ". " : "") + (inCheck ? "Check! Your move" : "Your move") + (state.moves.length ? ` (move ${n})` : "");
    }
    $("retry").hidden = !(failed && !mine);
    note = "";

    $("promo").hidden = !promoting;
    if (!promoting) $("promoPick").innerHTML = "";
    else if (!$("promoPick").firstChild) {
      $("promoPick").innerHTML = ["q", "r", "b", "n"].map((t) =>
        `<button data-piece="${t}" class="pc-btn ${state.human}" aria-label="${NAMES[t]}">${art(state.human, t)}</button>`).join("");
    }
    const res = $("result");
    res.hidden = !over || resultHidden;
    if (over) {
      $("resultTitle").textContent = !over.winner ? "Draw" : over.winner === state.human ? "You win!" : "You lose";
      $("resultWhy").textContent = "By " + over.reason + ".";
    }

    $("undo").disabled = !humanMoved();
    for (const b of $("levels").children) b.setAttribute("aria-pressed", String(b.dataset.level === state.level));
    for (const b of $("sides").children) b.setAttribute("aria-pressed", String(b.dataset.side === state.human));
    $("showAi").checked = state.showAi;
  }

  // ---- controls ----
  $("levels").innerHTML = CH.LEVELS.map((l) => `<button data-level="${l.id}">${l.name}</button>`).join("");
  $("levels").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    state.level = b.dataset.level; save(); render();
  });
  // Starting over during a game needs a second tap, so a slip next to Undo can't wipe it.
  function confirmed(what, btn, label) {
    const midGame = humanMoved() && !over;
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    const restore = () => { btn.textContent = btn.dataset.label; };
    if (!midGame || (confirmWhat === what && Date.now() < confirmUntil)) { confirmWhat = ""; restore(); return true; }
    confirmWhat = what; confirmUntil = Date.now() + 3000;
    btn.textContent = label;
    setTimeout(() => { if (Date.now() >= confirmUntil || confirmWhat !== what) restore(); }, 3050);
    return false;
  }
  $("sides").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const side = b.dataset.side;
    if (side === state.human) return; // already playing this side
    if (confirmed("side", b, "Tap again")) newGame(side);
  });
  $("showAi").addEventListener("change", (e) => { state.showAi = e.target.checked; save(); render(); });
  $("undo").addEventListener("click", undo);
  $("newGame").addEventListener("click", (e) => {
    if (confirmed("new", e.currentTarget, "Tap again to restart")) newGame();
  });
  $("retry").addEventListener("click", () => engine.retry());
  $("resultNew").addEventListener("click", (e) => { e.stopPropagation(); newGame(); });
  // Close a card without using it.
  function closeCard() {
    if (promoting) { promoting = null; selected = ""; }
    else resultHidden = true;
    render();
    boardEl.focus({ preventScroll: true });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (!$("promo").hidden || !$("result").hidden)) { e.preventDefault(); closeCard(); }
  });
  // Tap outside a card: look at the final position, or don't promote after all.
  $("result").addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target === $("result")) closeCard();
  });
  $("promo").addEventListener("click", (e) => {
    e.stopPropagation();
    const b = e.target.closest("button");
    if (b && promoting) { play(promoting.from + promoting.to + b.dataset.piece); boardEl.focus({ preventScroll: true }); }
    else if (e.target === $("promo")) closeCard();
  });

  // Keep the game across a page reload inside Claude, and offline install elsewhere.
  const hot = self.claude && self.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => state);
  const start = (data) => {
    load(data);
    engine.load();
    nextTurn();
    render();
  };
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data || null);

  try {
    if ("serviceWorker" in navigator && location.protocol === "https:" && !hot) navigator.serviceWorker.register("sw.js").catch(() => {});
  } catch (e) { /* not allowed in a sandboxed frame */ }
}
