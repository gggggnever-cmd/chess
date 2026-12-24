"""Builds the app icons: the red knight on the wood board, over the ZERØ STUDIO band.

python3 art/icons.py <knight render .png> <board .png> <icons folder>
"""
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFont

knight, board, out = sys.argv[1:4]
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def feather(im, side=0.22, foot=0.14):
    """Fade the soft shadow to nothing before the render's edge, so no box shows."""
    w, h = im.size
    solid = im.getchannel("A").point(lambda a: 255 if a > 200 else 0)
    ramp = lambda i, n, d: 255 if d == 0 else int(255 * min(1, i / d, (n - 1 - i) / d))
    x = Image.new("L", (w, 1))
    x.putdata([ramp(i, w, w * side) for i in range(w)])
    y = Image.new("L", (1, h))
    y.putdata([int(255 * min(1, (h - 1 - i) / (h * foot))) for i in range(h)])
    fade = ImageChops.multiply(x.resize((w, h)), y.resize((w, h)))
    soft = ImageChops.multiply(im.getchannel("A"), fade)
    im = im.copy()
    im.putalpha(ImageChops.lighter(soft, ImageChops.multiply(im.getchannel("A"), solid)))
    return im


wood = Image.open(board).convert("RGB").crop((0, 0, 320, 320)).resize((1024, 1024), Image.LANCZOS)
piece = feather(Image.open(knight).convert("RGBA"))


def icon(maskable, size, name):
    im = Image.new("RGB", (1024, 1024))
    im.paste(wood.crop((0, 128, 1024, 1024)), (0, 0))
    s = 660 if maskable else 820
    n = piece.resize((s, s), Image.LANCZOS)
    im.paste(n, (512 - s // 2, (768 - s) // 2 + (10 if maskable else -10)), n)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 768, 1024, 1024), fill=(30, 27, 24))
    d.text((512, 872 if maskable else 896), "ZERØ STUDIO", fill=(240, 192, 60), anchor="mm",
           font=ImageFont.truetype(FONT, 76 if maskable else 92))
    im.resize((size, size), Image.LANCZOS).save(f"{out}/{name}", optimize=True)


icon(False, 512, "icon-512.png")
icon(False, 192, "icon-192.png")
icon(True, 512, "icon-maskable-512.png")
