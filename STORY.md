# The story of Chess

## Why GG built it
GG had just made a Chinese chess game that shows danger at a glance: a piece the computer could take turns red, and yellow if it's protected. He wanted the same thing for Western chess: "Build an English chess game. Similar red and yellow rule."

## How it was made
Built on 2026-12-23 by Claude (Claude Code) as a Zero Studio project, on the pattern of the Chinese chess game. Nothing was reinvented that already existed: the computer opponent is Stockfish, the strongest free chess engine, in a small build that runs inside a web page; the rules come from chess.js; the pieces are pictures of a beautiful free 3D chess set made by Moeen Sayed and Mujtaba Sayed. The new parts are the board, the threat colours, and the three gentler levels, which look at every move and then sometimes pick a worse one on purpose, because even Stockfish's own weakest setting beats many casual players.
