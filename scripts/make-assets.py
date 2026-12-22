#!/usr/bin/env python3
"""generate og.png (1200x630) + pwa icons: abstract reject/accept
two-panel grammar, hatched x over dotted check, wordmark below.
original shapes only, system font."""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), "..")
ASSETS = os.path.join(ROOT, "assets")

def font(size):
    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                 "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

def panel(d, box, fill, kind):
    d.rectangle(box, fill=fill)
    x0, y0, x1, y1 = box
    if kind == "hatch":
        for x in range(x0 - (y1 - y0), x1, 26):
            d.line([(x, y1), (x + (y1 - y0), y0)], fill=(0, 0, 0), width=9)
    elif kind == "dots":
        for x in range(x0 + 26, x1 - 10, 52):
            for y in range(y0 + 26, y1 - 10, 52):
                d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=(255, 255, 255))
    d.rectangle(box, outline=(0, 0, 0), width=6)

def draw_mark(img):
    d = ImageDraw.Draw(img, "RGBA")
    w, h = img.size
    top = (int(w * .06), int(h * .07), int(w * .94), int(h * .40))
    bot = (int(w * .06), int(h * .44), int(w * .94), int(h * .77))
    panel(d, top, (75, 85, 99), "hatch")
    panel(d, bot, (15, 118, 110), "dots")
    cx, cy = w // 2, (top[1] + top[3]) // 2
    r = int(h * .085)
    d.line([(cx - r, cy - r), (cx + r, cy + r)], fill="white", width=max(8, h // 42))
    d.line([(cx + r, cy - r), (cx - r, cy + r)], fill="white", width=max(8, h // 42))
    cx, cy = w // 2, (bot[1] + bot[3]) // 2
    d.line([(cx - r, cy), (cx - r // 3, cy + r), (cx + r + r // 2, cy - r)],
           fill="white", width=max(8, h // 42), joint="curve")
    return d

og = Image.new("RGB", (1200, 630), (16, 20, 24))
d = draw_mark(og)
d.text((600, 565), "reaction-prosthesis", font=font(58),
       fill=(232, 237, 242), anchor="mm")
og.save(os.path.join(ASSETS, "og.png"))

for size in (192, 512):
    icon = Image.new("RGB", (size, size), (16, 20, 24))
    draw_mark(icon)
    icon.save(os.path.join(ASSETS, f"icon-{size}.png"))
print("og.png 1200x630, icon-192.png, icon-512.png")
