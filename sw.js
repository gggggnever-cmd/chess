/* sw.js - offline play once loaded. GPL-3.0-or-later. Bump VERSION on every release. */
const VERSION = "chess-0.2.0";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "src/style.css", "src/exports-shim.js", "art/pieces.webp", "art/board.webp",
  "src/game.js", "src/engine.js", "src/engine-worker.js", "src/app.js", "vendor/chessjs/chess.js",
  "vendor/stockfish/stockfish-19-lite-single.js", "vendor/stockfish/stockfish-19-lite-single.wasm",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"
];
// Only this game's caches: other Zero Studio games share the same site address.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("chess-") && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: e.request.mode === "navigate" })
    .then((hit) => hit || fetch(e.request).then((res) => {
      // Put back anything missing from the cache, so offline play heals itself.
      if (res.ok && e.request.url.startsWith(self.registration.scope)) { const copy = res.clone(); e.waitUntil(c.put(e.request, copy)); }
      return res;
    }))));
});
