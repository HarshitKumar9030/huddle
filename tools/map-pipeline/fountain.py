"""Render the lotus court at native world-pixel scale. Pillow only."""

import math, random
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[2] / "assets/revisions/outdoors"
out.mkdir(parents=True, exist_ok=True)
rng = random.Random(74)
im = Image.new("RGBA", (256, 226))
g = ImageDraw.Draw(im)
ink = "#40445c"
foam = "#edffff"
mint = "#98f4ec"


def oval(x, y, w, h, c=None, o=None):
    g.ellipse((x - w, y - h, x + w, y + h), c, o)


def line(points, c, w=1):
    g.line(points, c, w)


def ring(y, a, b, c):
    oval(128, y, a, b, c)


def polar(a, b, t):
    return 128 + round(a * math.cos(t)), 118 + round(b * math.sin(t))


# Sandstone courses with radial joints and a glazed inner lip.
for y, a, b, c in [
    (137, 125, 88, (80, 61, 77, 58)),
    (133, 125, 89, ink),
    (131, 124, 89, "#88747c"),
    (128, 124, 88, "#c0977e"),
    (123, 124, 88, "#e1b98e"),
    (121, 126, 88, ink),
    (119, 126, 88, "#bb9073"),
    (118, 126, 87, "#ffebbf"),
    (119, 123, 85, "#f5d6a7"),
]:
    ring(y, a, b, c)
for i in range(32):
    t = math.tau * (i + 0.5) / 32
    a = polar(125, 87, t)
    line([a, polar(108, 74, t)], "#b68e7c")
    line([polar(124, 86, t + 0.014), polar(108, 74, t + 0.014)], "#fff2ce")
    if a[1] > 120:
        line([(a[0], a[1] + 4), (a[0], a[1] + 13)], "#967570")
    x, y = polar(118, 81, i * math.tau / 32)
    if i % 4 == 0:
        g.polygon([(x - 5, y), (x, y - 3), (x + 5, y), (x, y + 3)], "#347689", ink)
        line([(x - 2, y), (x + 2, y)], mint)
for y, a, b, c in [
    (118, 111, 76, "#fff5cf"),
    (118, 109, 74, ink),
    (120, 108, 73, "#39728b"),
    (124, 107, 69, "#2493ae"),
    (126, 104, 66, "#3ab9c5"),
    (128, 98, 62, "#52d0ce"),
    (129, 89, 54, "#6adcd1"),
]:
    ring(y, a, b, c)
for i in range(125):
    x = rng.randrange(28, 218)
    y = rng.randrange(62, 190)
    if ((x - 128) / 96) ** 2 + ((y - 127) / 61) ** 2 < 1:
        line(
            [(x, y), (x + rng.randrange(2, 10), y)],
            rng.choice(["#43bfc1", "#93ecdb", "#78e2d9"]),
        )
for x, y in [(44, 130), (199, 97), (85, 168)]:
    for u, v in [(0, 0), (9, -6), (-6, 6)]:
        oval(x + u, y + v + 1, 6, 3, "#237a7e")
        oval(x + u, y + v, 6, 3, "#62b86f")
        line([(x + u, y + v), (x + u + 5, y + v)], "#9bd878")
    oval(x, y - 2, 4, 2, "#f4858c")
    oval(x, y - 4, 2, 2, "#ffdad2")
    g.point((x, y - 3), "#ffaf4e")
# Carved pedestal.
for y, a, b, c in [
    (131, 45, 20, "#32abb9"),
    (126, 38, 16, ink),
    (123, 37, 16, "#a18075"),
    (120, 37, 15, "#ffdfad"),
    (118, 30, 12, "#c4906c"),
    (115, 27, 11, "#f7c88f"),
    (112, 23, 9, ink),
]:
    ring(y, a, b, c)
g.rectangle((107, 85, 149, 112), "#ae775e")
for x in range(108, 149, 6):
    g.rectangle((x, 89, x + 3, 112), "#eeb681")
    line([(x, 94), (x, 110)], "#ffe1a2")
for y, a, b, c in [
    (104, 24, 10, "#926853"),
    (100, 28, 11, "#ecaf73"),
    (97, 33, 13, "#ffd793"),
    (94, 39, 14, ink),
    (91, 43, 15, "#b37550"),
    (88, 45, 16, "#ffcf85"),
    (86, 44, 15, "#ffecad"),
    (86, 40, 13, "#378c9e"),
    (87, 38, 11, "#79e2da"),
]:
    ring(y, a, b, c)


# Each spill curves out and down into a separate ripple.
def jet(x, y, u, v, lift):
    for a, b, c in [(16, 6, "#33acbc"), (13, 4, mint), (8, 2, foam)]:
        oval(u, v, a, b, None, c)
    for _ in range(16):
        rx = u + rng.randint(-9, 9)
        ry = v - rng.randint(0, 7)
        line([(rx, ry), (rx, ry + 1)], foam)
    for shift, color, width in [
        (2, "#238cac", 6),
        (0, "#70dfe8", 6),
        (-1, "#bbfff8", 3),
        (-2, foam, 1),
    ]:
        pts = []
        for i in range(81):
            t = i / 80
            pts.append(
                (
                    round(x + (u - x) * t) + shift,
                    round(y + (v - y) * t * t - 4 * lift * t * (1 - t)),
                )
            )
        line(pts, color, width)


for s in [-1, 1]:
    jet(128 + 39 * s, 84, 128 + 72 * s, 122, 15)
    jet(128 + 27 * s, 95, 128 + 45 * s, 147, 7)
jet(128, 98, 128, 166, 1)
# Faceted brass lotus with folded outer petals.
oval(128, 84, 23, 7, "#377f85")
for dx, dy, w in [
    (0, 7, 16),
    (-25, 24, 12),
    (25, 24, 12),
    (-40, 49, 10),
    (40, 49, 10),
    (-15, 38, 12),
    (15, 38, 12),
    (0, 46, 11),
]:
    tip = (128 + dx, dy)
    mid = (128 + dx * 0.62, (dy + 86) // 2)
    side = lambda v: (round(mid[0] + w * v), round(mid[1] + dx * 0.22 * v))
    foot = (128 + dx // 5, 86)
    g.polygon([tip, side(1), foot, side(-1)], "#ed9735")
    g.polygon([tip, side(-1), foot, mid], "#ffd361")
    line([side(-1), tip, mid], "#fff1ac", 2)
    line([tip, side(1), foot, side(-1), tip], "#995337")
oval(128, 85, 13, 3, "#da8134")
line([(119, 84), (137, 84)], "#ffde71", 2)
im.save(out / "fountain.png")
