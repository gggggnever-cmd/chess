"""Puts the 36 rendered pieces into one picture, 6 kinds across, 6 colours down.

Run: python3 art/sheet.py <render outdir> art/pieces.webp   (needs Pillow, numpy)
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1:3]
KINDS, ROWS = "kqbnrp", ["w", "b", "wr", "wy", "br", "by"]

def edge(im):
    """A thin dark edge, so ivory stands off the light squares."""
    solid = im.getchannel("A").point(lambda v: 255 if v > 200 else 0)
    halo = solid.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(im.width / 90)).point(lambda v: int(v * .42))
    o = Image.new("RGBA", im.size, (48, 30, 14, 0))
    o.putalpha(halo)
    o.alpha_composite(im)
    return o

def feather(im):
    """Fades the shadow out before the cell's sides and bottom."""
    a = np.asarray(im).astype("f4").copy()
    s = im.width
    x = np.arange(s)
    f = s * .07
    m = np.clip(np.minimum(x, s - 1 - x) / f, 0, 1)
    m = m * m * (3 - 2 * m)
    down = np.ones(s)
    down[-int(f):] = m[-int(f):]
    a[..., 3] *= m[None, :] * down[:, None]
    return Image.fromarray(a.astype("u1"))

cells = [[Image.open(f"{src}/{r}_{k}.png").convert("RGBA") for k in KINDS] for r in ROWS]
s = cells[0][0].width
sheet = Image.new("RGBA", (6 * s, 6 * s))
for y, row in enumerate(cells):
    for x, im in enumerate(row):
        sheet.paste(feather(edge(im) if ROWS[y][0] == "w" else im), (x * s, y * s))
sheet.save(out, quality=88, method=6, alpha_quality=92)
