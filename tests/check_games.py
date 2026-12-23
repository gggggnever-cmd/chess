"""Checks games from tests/play.js against python-chess, a separate rules library.

Needs `pip install chess` (tests only; the game doesn't use it).
Run: python3 tests/check_games.py games.jsonl
The colour rule is worked out here in a different way from src/game.js: play every
legal capture, then look for a legal reply that takes the capturing piece.
"""
import collections, json, sys
import chess

def colours(board, side):
    b = board.copy(stack=False)
    if b.turn == side:               # look as if the other side were to move
        b.turn = not side
        b.ep_square = None
    out = {}
    for m in b.generate_pseudo_legal_captures():
        if b.is_into_check(m) or b.piece_type_at(m.to_square) == chess.KING:
            continue
        victim = m.to_square
        if b.is_en_passant(m):
            victim += 8 if b.turn == chess.BLACK else -8
        after = b.copy(stack=False)
        after.push(m)
        back = any(r.to_square == m.to_square for r in after.legal_moves)
        out[victim] = out.get(victim, True) and back
    res = {chess.square_name(s): "yellow" if ok else "red" for s, ok in out.items()}
    k = board.king(side)
    if board.is_attacked_by(not side, k):
        res[chess.square_name(k)] = "red"
    return res

def result(b):
    if b.is_checkmate(): return "b" if b.turn == chess.WHITE else "w"
    if b.is_stalemate() or b.is_insufficient_material() or b.is_repetition(3) or b.halfmove_clock >= 100: return "draw"
    return None

games = positions = 0
problems, ends, seen, score = [], collections.Counter(), collections.Counter(), collections.defaultdict(collections.Counter)
slowest = collections.Counter()
for line in open(sys.argv[1]):
    g = json.loads(line)
    games += 1
    b = chess.Board()
    for i, p in enumerate(g["plies"]):
        positions += 1
        where = f"game {games} ply {i} {p['fen']}"
        if b.fen(en_passant="legal").split()[:4] != p["fen"].split()[:4]: problems.append(f"{where}: position is {b.fen()}")
        if sorted(m.uci() for m in b.legal_moves) != p["legal"]: problems.append(f"{where}: legal moves differ")
        if b.is_check() != p["check"]: problems.append(f"{where}: check differs")
        for side, key in ((chess.WHITE, "w"), (chess.BLACK, "b")):
            want = colours(b, side)
            if want != p[key]: problems.append(f"{where}: {key} colours {p[key]} should be {want}")
            seen.update(p[key].values())
        r = result(b)
        last = i == len(g["plies"]) - 1
        if not last and r: problems.append(f"{where}: game went on after {r}")
        if last:
            got = g["over"] and (g["over"]["winner"] or "draw")
            if got != r: problems.append(f"{where}: result {got} should be {r}")
        else:
            m = chess.Move.from_uci(g["moves"][i])
            seen["en passant"] += b.is_en_passant(m); seen["castling"] += b.is_castling(m); seen["promotion"] += bool(m.promotion)
            b.push(m)
    o = g["over"]
    ends[o["reason"] if o else "stopped at 400 moves"] += 1
    w = o and o["winner"]
    if g["white"] != g["black"]:
        pair = " v ".join(sorted((g["white"], g["black"])))
        score[pair][g["white"] if w == "w" else g["black"] if w == "b" else "draw"] += 1
    for k, v in g["times"].items(): slowest[k] = max(slowest[k], v["max"])

print(json.dumps({"games": games, "positions": positions, "problems": len(problems), "ends": ends, "seen": seen, "scores": score, "slowest_ms": slowest}, indent=1))
for p in problems[:10]: print("PROBLEM", p)
sys.exit(1 if problems else 0)
