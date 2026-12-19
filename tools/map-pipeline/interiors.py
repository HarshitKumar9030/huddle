"""Repaint Zenith interiors. Run manually with Pillow, then pnpm assets."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageColor
import json
import math

root = Path(__file__).resolve().parents[2] / "assets"
src = root / "zenith/campus-v3"
out = root / "revisions/interiors"
out.mkdir(parents=True, exist_ok=True)
props = {
    p.stem: Image.open(p).convert("RGBA")
    for p in (root / "zenith/huddle-v2/props").glob("*.png")
}
campus = json.loads((src / "campus.json").read_text())
ink, navy, ice, cream, peach, mint, sun = (
    "#414461",
    "#566080",
    "#b3c7dc",
    "#fff5da",
    "#ff8d75",
    "#61e6ca",
    "#ffc95e",
)
colors = [
    "#5275bb",
    "#3d9486",
    "#8564b1",
    "#ce735b",
    "#579686",
    "#517dc4",
    "#d39553",
    "#677997",
    "#d9745b",
    "#437a9a",
    "#d68647",
]


def shade(c, n):
    return tuple(max(0, min(255, v + n)) for v in ImageColor.getrgb(c))


def canvas(w, h):
    global im, draw
    im = Image.new("RGBA", (w, h))
    draw = ImageDraw.Draw(im)


def box(x, y, w, h):
    return x, y, x + w - 1, y + h - 1


def rect(x, y, w, h, c, b=None):
    if h <= 0 or w <= 0:
        return
    draw.rectangle(box(x, y, w, h), c, b)


def oval(x, y, w, h, c, b=None):
    draw.ellipse(box(x, y, w, h), c, b)


def roundbox(x, y, w, h, r, c, b=None):
    draw.rounded_rectangle(box(x, y, w, h), r, c, b)


def line(x, y, u, v, c):
    draw.line((x, y, u, v), c)


def slab(x, y, w, h, d, c, r=2):
    roundbox(x, y + d, w, h, r, shade(c, -65), ink)
    roundbox(x, y, w, h, r, c, shade(c, -82))
    rect(x + r, y + 1, w - 2 * r, 1, shade(c, 37))
    rect(x + r, y + h - 2, w - 2 * r, 1, shade(c, -22))


def put(k, x, y):
    im.alpha_composite(props[k], (x, y))


def export(name):
    props[name] = im
    im.save(out / (name + ".png"))


def screen(x, y, w, h, style):
    slab(x + w // 2 - 5, y + h + 1, 11, 4, 1, "#8c98af")
    rect(x + w // 2 - 2, y + h - 1, 5, 4, navy)
    slab(x, y, w, h, 2, "#4e5474")
    rect(x + 2, y + 2, w - 4, h - 4, "#283153")
    if style == 0:
        for i in range(3, h - 2, 2):
            a = x + 3 + (i // 2) % 3
            rect(a, y + i, 3, 1, [mint, sun, peach][i % 3])
            rect(a + 4, y + i, 3 + i % 4, 1, ice)
    elif style == 1:
        rect(x + 2, y + 2, w - 4, h - 4, "#8580df")
        oval(x + w - 12, y + 3, 7, 7, "#ffcd80")
        for j in range(2, w - 2):
            t = int(4 + 2 * math.sin(j * 0.38))
            rect(x + j, y + h - 2 - t, 1, t, "#ff9dac")
            rect(x + j, y + h - 4, 1, 2, "#555492")
    elif style == 2:
        for j in range(3, w - 3):
            k = int(2 + abs(math.sin(j * 0.53)) * ((j * 7) % 6))
            rect(x + j, y + h - 3 - k, 1, k, mint if j % 4 else sun)
    else:
        rect(x + 2, y + 2, w - 4, h - 4, "#6bb8db")
        rect(x + 4, y + 4, w - 10, h - 8, "#eef5ff")
        rect(x + 5, y + 5, 4, h - 10, "#8ba4de")
        rect(x + w - 9, y + 6, 5, 4, peach)
    rect(x + w - 5, y + h - 1, 2, 1, mint)


def sprout(x, y):
    slab(x + 2, y + 10, 10, 8, 1, "#dc8164")
    rect(x + 1, y + 10, 12, 3, "#ffc084")
    for dx, dy in [(-6, 4), (6, 3), (-3, 1), (2, 0), (0, 5)]:
        line(x + 7, y + 10, x + 7 + dx, y + dy, "#327362")
        oval(x + 5 + dx, y + dy, 5, 6, "#52b678", "#337767")
        rect(x + 6 + dx, y + dy + 1, 2, 2, "#a9d866")


def headset(x, y):
    oval(x, y, 14, 13, None, ink)
    oval(x + 1, y + 1, 12, 11, None, navy)
    for i in (0, 10):
        slab(x + i, y + 6, 4, 7, 1, "#7979b8", 1)


def wing(x, y, w, h, theme, tilt):
    # Draw on a separate surface so the panel can turn without skewing its foot.
    global im, draw
    oval(x + 2, 33, w - 1, 5, "#c5ccd4")
    slab(x + w // 2 - 6, 32, 12, 4, 1, "#71819b")
    rect(x + w // 2 - 2, y + h - 5, 5, 35 - y - h + 5, ink)
    base = im
    canvas(w, h + 6)
    screen(0, 0, w, h, theme)
    panel = im.crop((0, 0, w, h + 2))
    im = base
    draw = ImageDraw.Draw(im)
    for i in range(w):
        offset = round(tilt * (i / (w - 1) - 0.5))
        im.alpha_composite(panel.crop((i, 0, i + 1, h + 2)), (x + i, y + offset))
    side = x + w - 1 if tilt > 0 else x
    rect(side, y + abs(tilt) // 2, 2, h + 2, ink)
    rect(side, y + abs(tilt) // 2 + 2, 1, h - 3, navy)


def controller(x, y):
    for u in (0, 11):
        oval(x + u, y, 7, 10, ink)
        oval(x + u + 1, y + 1, 5, 7, navy)
    rect(x + 3, y, 12, 7, ink)
    rect(x + 3, y + 1, 12, 5, navy)
    rect(x + 2, y + 3, 5, 1, cream)
    rect(x + 4, y + 1, 1, 5, cream)
    rect(x + 12, y + 3, 2, 2, peach)
    rect(x + 14, y + 1, 2, 2, mint)


def flask(x, y):
    oval(x, y + 10, 10, 4, "#beafab")
    roundbox(x + 1, y + 2, 8, 11, 3, "#4085a5", ink)
    rect(x + 2, y + 5, 2, 6, "#80d6e7")
    rect(x + 2, y, 6, 3, navy)
    rect(x + 5, y + 6, 3, 3, cream)


def arc_lamp():
    oval(4, 35, 14, 6, ink)
    oval(4, 34, 14, 5, navy)
    for i in range(24):
        a = i * math.pi / 23
        x = round(25 - 15 * math.cos(a))
        y = round(24 - 19 * math.sin(a))
        rect(x, y, 3, 3, ink)
        rect(x, y, 1, 2, ice)
    rect(10, 24, 3, 13, ink)
    rect(11, 24, 1, 12, ice)
    oval(34, 17, 13, 10, "#e47d51", ink)
    oval(34, 24, 13, 5, sun)
    oval(37, 24, 7, 3, cream)


def pack(c):
    canvas(19, 25)
    roundbox(5, 0, 9, 7, 3, None, ink)
    roundbox(0, 7, 19, 16, 3, shade(c, -46), ink)
    slab(2, 3, 15, 18, 3, c, 4)
    rect(4, 9, 11, 1, shade(c, -40))
    rect(6, 10, 1, 2, cream)
    slab(3, 13, 13, 7, 1, c, 2)
    rect(8, 14, 4, 3, "#ffe9ad")


def desk(n, wood):
    canvas(80, 64)
    top = "#ebbb88" if wood else "#f6f5ef"
    for x in [3, 71]:
        rect(x, 48, 6, 16, navy, ink)
        rect(x + 1, 53, 2, 10, ice)
    slab(0, 21, 80, 32, 6, top)
    rect(3, 54, 74, 2, "#ae785b" if wood else "#a0afc1")
    if wood:
        for i in range(5):
            rect(4 + 9 * i, 25 + 5 * i, 18, 1, "#dfa678")
    if n in (0, 1, 2, 3):
        roundbox(16, 36, 48, 15, 3, ["#61749a", "#9398bb", "#578d96", "#856982"][n])
        if n == 0:
            put("pc-tower", 3, 14)
            wing(17, 13, 28, 18, 1, -4)
            wing(46, 13, 24, 19, 0, 8)
            controller(3, 40)
        elif n == 1:
            for x in [9, 58]:
                slab(x, 22, 12, 15, 2, "#93745f")
                oval(x + 2, 26, 8, 8, ink)
                oval(x + 4, 28, 4, 4, sun)
            wing(23, 12, 33, 19, 2, -3)
            flask(66, 34)
        elif n == 2:
            screen(22, 13, 36, 20, 3)
            sprout(3, 17)
            put("coffee", 65, 30)
        else:
            put("pc-tower", 62, 13)
            wing(4, 14, 23, 18, 0, -8)
            wing(29, 12, 30, 19, 2, 3)
        put("keyboard", 25, 41)
        put("mouse", 49, 41)
        if n == 1:
            headset(3, 36)
        if n == 3:
            put("books", 3, 36)
    elif n in (4, 5, 6, 7):
        roundbox(21, 30, 34, 20, 2, "#b38467" if wood else ice)
        screen(26, 18, 24, 16, n % 4)
        slab(24, 35, 28, 12, 1, "#a7b7cf")
        for i in range(27, 50, 3):
            for j in (37, 39, 41):
                rect(i, j, 2, 1, navy)
        rect(35, 43, 7, 2, cream)
        if n == 4:
            put("lamp", 3, 4)
            put("books", 58, 29)
        elif n == 5:
            sprout(6, 18)
            headset(58, 26)
            put("coffee", 6, 38)
        elif n == 6:
            put("books", 5, 20)
            slab(57, 23, 16, 20, 1, "#fff5df")
            for j in range(28, 40, 3):
                rect(60, j, 9, 1, "#cb9b84")
            line(65, 40, 73, 30, navy)
        else:
            put("coffee", 57, 33)
            slab(7, 24, 10, 17, 1, "#525e7c")
            rect(9, 26, 6, 9, mint)
            sprout(60, 12)
    elif n in (8, 9):
        put("3d-printer" if n == 8 else "robot-arm", 4, 5)
        put("laptop", 48, 19)
        for x in range(45, 68, 6):
            rect(x, 45, 4, 3, [sun, navy, mint][x % 5 % 3])
    elif n == 11:
        # Industrial design studio, cutting mat and pen display.
        roundbox(2, 23, 76, 28, 2, "#6bc7b3")
        for a in range(6, 76, 5):
            rect(a, 24, 1, 26, "#85d7bc")
        for b in range(26, 51, 5):
            rect(4, b, 72, 1, "#85d7bc")
        wing(14, 11, 33, 19, 3, -4)
        slab(23, 37, 30, 11, 1, "#465271")
        rect(26, 39, 23, 7, "#939ebd")
        line(42, 45, 55, 37, ink)
        sprout(60, 12)
        slab(59, 34, 13, 14, 1, "#f5edcd")
        for j in range(3):
            rect(61, 37 + 3 * j, 8, 1, ice)
        flask(4, 33)
    elif n == 12:
        # Architect's desk
        slab(29, 32, 22, 17, 1, "#edd2b5")
        rect(31, 33, 18, 14, cream)
        for v in [35, 39, 43]:
            rect(33, v, 13, 1, ice)
        line(42, 45, 50, 35, peach)
        put("books", 59, 21)
        put("coffee", 61, 38)
        arc_lamp()
    elif n == 13:
        # Streaming rig
        wing(6, 14, 25, 18, 1, -6)
        wing(32, 12, 24, 19, 2, 4)
        put("keyboard", 19, 40)
        put("mouse", 43, 40)
        oval(60, 34, 13, 5, navy)
        rect(65, 23, 3, 13, ink)
        roundbox(62, 15, 9, 15, 4, navy, ink)
        for j in [18, 20, 22, 24]:
            rect(64, j, 5, 1, ice)
        rect(65, 27, 3, 1, peach)
        headset(57, 37)
    else:
        # Observatory desk and record player
        slab(4, 24, 24, 21, 2, "#7888a0")
        oval(7, 25, 17, 17, "#252941")
        oval(12, 30, 7, 7, peach)
        line(24, 26, 20, 35, cream)
        screen(33, 15, 25, 17, 1)
        put("keyboard", 34, 41)
        put("coffee", 63, 31)
    if n in (2, 5, 7, 10, 13):
        # A pen drawer with a brass pull.
        slab(56, 52, 20, 9, 2, "#bc896c", 1)
        rect(63, 55, 6, 2, "#78525b")
        rect(64, 55, 4, 1, sun)
    export(f"table-{int(wood)}-{n}")


for i, c in enumerate(["#4dad83", "#c06955", "#687bc9", "#cb913f"]):
    pack(c)
    export("ruck-" + str(i))
for n in range(14):
    for wood in [True, False]:
        desk(n, wood)
for i, c in enumerate(colors):
    canvas(26, 26)
    for x in [4, 18]:
        oval(x, 20, 5, 6, ink)
    oval(3, 1, 20, 18, shade(c, -32), ink)
    oval(5, 2, 16, 11, shade(c, 35))
    for x in [0, 22]:
        slab(x, 8, 4, 10, 2, "#717b95", 1)
    roundbox(4, 7, 18, 16, 5, ink)
    roundbox(5, 8, 16, 13, 4, c)
    rect(8, 9, 10, 1, shade(c, 55))
    for y in range(11, 19, 2):
        for x in range(8 + (y // 2) % 2, 19, 2):
            rect(x, y, 1, 1, shade(c, -36))
    if i in (0, 1, 2, 9, 10):
        for side in [0, 1]:
            x = 7 + 10 * side
            line(x, 12, 12 + side, 17, shade(c, -43))
            line(x, 13, 12 + side, 18, shade(c, 38))
        rect(11, 10, 4, 2, shade(c, -38))
    rect(11, 16, 4, 7, navy)
    rect(12, 17, 1, 4, ice)
    export("seat-" + str(i))
for i, c in enumerate(["#ee926e", "#69b9af", "#9684cf"]):
    canvas(86, 40)
    for x in [7, 74]:
        rect(x, 32, 5, 8, ink)
    slab(2, 6, 82, 25, 6, c, 4)
    for x in [7, 31, 55]:
        slab(x, 0, 24, 20, 2, c, 4)
        for j in [x + 6, x + 16]:
            for y in [6, 13]:
                rect(j, y, 2, 2, shade(c, -41))
                rect(j, y + 2, 2, 1, shade(c, 39))
        slab(x, 19, 24, 12, 4, ["#ffbd8a", "#91daca", "#bfa4ef"][i], 3)
    for x in [0, 78]:
        slab(x, 12, 8, 18, 5, c)
    slab(10, 10, 13, 13, 2, "#ffcf67", 4)
    for a in range(3):
        rect(13 + a, 14 + a, 7 - a * 2, 1, cream)
    export("banquette-" + str(i))
for i, c in enumerate(["#5684d7", "#eb718e", "#8f68ca"]):
    canvas(32, 29)
    oval(0, 3, 32, 26, shade(c, -39), ink)
    oval(1, 0, 29, 24, c)
    oval(4, 2, 20, 15, shade(c, 22))
    oval(9, 9, 16, 10, shade(c, -17))
    line(21, 4, 14, 13, shade(c, -28))
    line(6, 19, 11, 23, shade(c, 27))
    rect(24, 20, 4, 2, cream)
    export("pouf-" + str(i))
canvas(58, 34)
for x in (9, 44):
    rect(x, 20, 5, 14, "#865951", ink)
oval(0, 4, 58, 28, "#a66a50", ink)
oval(0, 0, 58, 28, "#f6c890", "#ba795e")
oval(3, 2, 52, 23, None, "#ffdfaa")
rect(9, 11, 16, 1, "#ebb680")
export("round-table")

# A resident ginger cat curls up on the lounge banquette.
canvas(86, 40)
put("banquette-2", 0, 0)
oval(47, 21, 25, 8, "#96647f")
oval(46, 14, 24, 13, "#f39547", "#853f43")
for x in (57, 62, 66):
    rect(x, 15, 2, 4, "#bb623a")
for x in (44, 55):
    draw.polygon([(x, 17), (x, 9), (x + 5, 15)], "#e67d43", "#85434b")
oval(43, 13, 18, 13, "#ffad56", "#8c4940")
oval(47, 19, 11, 6, cream)
for x in [46, 54]:
    rect(x, 18, 4, 1, ink)
rect(51, 20, 2, 1, "#ad5046")
roundbox(57, 23, 15, 5, 2, "#ffb568", "#a65246")
rect(58, 24, 4, 3, cream)
export("nap-club")

# A different collection on each wing's end shelves.
for i in range(3):
    canvas(48, 52)
    put("shelf", 0, 0)
    rect(3, 4, 42, 13, "#414560")
    rect(3, 19, 22, 13, "#414560")
    for j in range(3):
        rect(5 + j * 6, 22, 5, 10, [navy, "#d67465", "#d3b573"][j])
        rect(6 + j * 6, 24, 3, 2, cream)
    if i == 0:
        # A tiny orrery
        oval(16, 5, 12, 11, "#edad62")
        line(11, 14, 33, 7, cream)
        line(11, 15, 34, 8, "#ffc97c")
        oval(6, 6, 5, 5, mint)
        rect(37, 12, 2, 2, cream)
    elif i == 1:
        for x, c in [(6, mint), (18, peach), (30, sun)]:
            rect(x + 3, 6, 4, 7, ice)
            oval(x, 9, 10, 7, c)
            rect(x + 2, 10, 2, 2, cream)
    else:
        roundbox(15, 6, 18, 10, 3, ice)
        rect(17, 8, 14, 6, ink)
        for x in (20, 27):
            rect(x, 9, 2, 3, mint)
        for x in (12, 33):
            rect(x, 9, 3, 5, peach)
    export("collection-" + str(i))


# Large split leaves, ceramic pots, and citrus trees for lounge corners.
for i in range(3):
    canvas(28, 38)
    roundbox(7, 26, 15, 12, 4, ink)
    roundbox(8, 27, 13, 10, 3, ["#d77954", "#aabed4", "#617595"][i])
    rect(10, 28, 2, 7, ["#edaf79", cream, ice][i])
    oval(6, 23, 17, 7, ice, navy)
    oval(8, 24, 13, 4, "#6a5051")
    if i == 1:
        rect(13, 12, 4, 15, "#734e46")
        rect(14, 14, 1, 12, "#cf8c58")
        for x, y in [(1, 6), (10, 5), (6, 0)]:
            oval(x, y, 17, 16, "#30765b")
            oval(x + 1, y + 1, 15, 12, "#68b55a")
            oval(x + 3, y + 2, 10, 6, "#94d968")
        for x, y in [(5, 10), (15, 5), (19, 13)]:
            oval(x, y, 4, 4, sun, "#dc8e41")
    else:
        for x, y in [(4, 6), (22, 4), (13, 0), (0, 12), (20, 15), (10, 8), (5, 18)]:
            line(14, 26, x + 3, y + 3, "#286358")
            for j in range(11):
                u = round(x + 3 + (11 - x) * j / 16)
                a = min(3, j, 10 - j)
                rect(u - a, j + y, 2 * a + 1, 1, "#286358")
                if a > 0:
                    rect(u - a + 1, j + y, a, 1, "#55ba75" if i == 0 else "#5eaa92")
                    rect(u, j + y, 1, 1, "#a8da77")
    export("botanic-" + str(i))

canvas(56, 36)
slab(0, 0, 56, 31, 4, "#465673")
rect(3, 5, 50, 23, "#2889a2")
rect(3, 6, 50, 13, "#49b9c5")
rect(3, 6, 50, 2, "#85ebdd")
for j in range(50):
    rect(3 + j, 25 + j % 3, 1, 3 - j % 3, "#ffe3b6")
for x in [5, 7, 11, 43, 46, 49]:
    for j in range(x % 7 + 6):
        rect(x + j % 3, 25 - j, 2, 1, "#22766e")
        rect(x + j % 3, 25 - j, 1, 1, "#69cb8a")
for x, y, c in [(15, 12, sun), (34, 18, peach), (23, 21, cream)]:
    oval(x, y, 7, 4, c)
    rect(x - 2, y, 2, 4, c)
    rect(x + 5, y + 1, 1, 1, ink)
    rect(x + 2, y, 1, 4, cream)
    oval(x + 8, y - 4, 3, 3, None, cream)
for x in [7, 36]:
    line(x, 14, x + 6, 8, "#a2efe6")
    line(x + 3, 14, x + 9, 8, "#8edcde")
export("reef")


# Rebuild the floor below the wall fixtures. The source collision plan stays intact.
# Community lounge furniture. The seat centres match the original beanbags.
walnut = "#925547"
teak = "#bf7954"
linen = "#ffda9f"
for i, c in enumerate(["#f69049", "#449991", "#cd734c"]):
    canvas(32, 29)
    for x in (3, 25):
        rect(x, 18, 4, 11, walnut, ink)
    slab(3, 1, 26, 17, 3, teak)
    slab(5, 1, 22, 14, 3, c, 3)
    slab(5, 13, 22, 10, 3, ["#ffb553", "#74bfb0", "#e89065"][i])
    for x in [1, 26]:
        slab(x, 9, 5, 12, 4, teak, 1)
    rect(7, 4, 18, 1, shade(c, 24))
    export(f"armchair-{i}")

canvas(86, 40)
for x in (7, 74):
    rect(x, 30, 5, 10, walnut, ink)
slab(2, 4, 82, 29, 5, teak, 4)
for x in (6, 43):
    slab(x, 0, 37, 20, 4, "#efb276", 3)
    slab(x, 17, 37, 14, 4, linen, 3)
for x in (0, 77):
    slab(x, 10, 9, 20, 4, "#d09464")
for x, y, c in [(16, 8, "#e46a3d"), (8, 14, "#7289a6"), (61, 10, "#547689")]:
    slab(x, y, 15, 13, 2, c, 3)
    for j in range(5):
        rect(x + 3 + j, y + 4 + j, 2, 2, cream)
        rect(x + 11 - j, y + 4 + j, 2, 2, cream)
export("honey-sofa")

canvas(58, 34)
for x in (5, 49):
    rect(x, 21, 4, 13, navy, ink)
slab(0, 5, 58, 22, 5, "#57647d", 4)
rect(4, 24, 50, 1, ice)
oval(4, 13, 16, 8, ink)
put("coffee", 6, 8)
put("laptop", 29, 0)
export("study-table")

canvas(30, 54)
slab(1, 28, 28, 20, 5, "#526079", 3)
rect(6, 49, 18, 2, ink)
oval(8, 32, 14, 8, walnut, ink)
rect(13, 21, 4, 15, teak, walnut)
oval(5, 7, 20, 20, "#ef8e3e", walnut)
oval(7, 10, 16, 16, "#ffc655")
oval(10, 12, 9, 12, "#fff2a1")
slab(11, 3, 8, 6, 1, teak)
rect(13, 4, 4, 3, walnut)
export("ember-lamp")

canvas(30, 43)
slab(0, 18, 30, 19, 5, "#58667e")
oval(6, 18, 18, 13, ice, navy)
oval(9, 19, 12, 6, ink)
for x, y in [(4, 8), (12, 4), (21, 8), (26, 2), (16, 11)]:
    line(15, 23, x, y, "#417464")
    oval(x - 3, y, 7, 5, "#b14474")
    rect(x - 2, y - 1, 3, 4, "#ff8aaa")
    rect(x, y + 1, 2, 2, sun)
export("orchids")

canvas(62, 63)
slab(0, 40, 62, 17, 6, "#657589")
rect(3, 43, 56, 9, "#3d5355")
for j in range(10):
    x = 5 + j * 5 + (j % 3)
    y = 5 + (j * 7) % 16
    rect(x, y, 3, 50 - y, "#387956")
    rect(x + 1, y, 1, 50 - y, "#94cc58")
    for a in range(y, 42, 9):
        rect(x - 1, a, 4, 1, "#92b957")
        side = 1 if (j + a) % 2 else -1
        for u in range(9):
            v = a - u // 2 + (u - 5) ** 2 // 6 - 3
            rect(x + side * u, v, 2, 5 - u // 3, "#277954")
            rect(x + side * u, v + 1, 2, 2, "#65bd5e")
            rect(x + side * u, v, 1, 1, "#a2db71")
export("bamboo")

# A paddle shelf, score tiles and a pair of paper cups.
canvas(44, 37)
slab(1, 11, 42, 21, 5, teak)
for x, c in [(4, peach), (26, navy)]:
    line(x + 5, 21, x + 10, 28, walnut)
    oval(x, 14, 11, 11, c, ink)
slab(5, 1, 34, 12, 2, navy)
for x, c in [(10, sun), (26, mint)]:
    rect(x, 4, 6, 7, None, c)
    rect(x, 7, 6, 1, c)
rect(21, 4, 2, 2, cream)
rect(21, 8, 2, 2, cream)
export("paddles")

canvas(61, 71)
for x in [4, 51]:
    rect(x, 9, 6, 62, walnut, ink)
slab(0, 0, 61, 63, 5, "#4da782")
rect(2, 2, 57, 59, None, cream)
rect(30, 2, 1, 59, cream)
rect(1, 31, 59, 4, "#357361")
slab(0, 26, 61, 6, 1, navy, 1)
for x in range(3, 60, 3):
    rect(x, 28, 1, 3, mint)
for x, y, c in [(9, 12, peach), (41, 41, navy)]:
    for u in [0, 1, 2]:
        line(x + 5 + u, y + 6, x + 10 + u, y + 14, walnut)
    oval(x, y, 12, 12, c, ink)
oval(39, 14, 4, 3, "#337463")
oval(38, 11, 4, 4, cream)
export("rally")

canvas(80, 43)
slab(0, 5, 80, 32, 6, "#b87752")
for x in range(4, 78, 5):
    rect(x, 31, 2, 10, walnut)
slab(0, 0, 80, 30, 4, "#ffd399")
rect(5, 32, 70, 2, "#a35b44")
slab(28, 31, 24, 9, 1, "#34635f")
for x in (33, 40, 47):
    oval(x, 34, 3, 4, cream)
export("cafe-bar")

canvas(44, 47)
for x in (6, 34):
    rect(x, 8, 4, 39, walnut, ink)
slab(2, 2, 40, 37, 4, teak)
rect(5, 5, 34, 30, "#305559")
rect(13, 11, 13, 9, cream)
oval(22, 11, 9, 7, None, cream)
rect(11, 21, 20, 1, cream)
for x in [16, 21]:
    line(x, 9, x + 2, 6, ice)
for y in (25, 29):
    rect(10, y, 13, 1, cream)
    rect(29, y, 5, 1, sun)
export("coffee-board")


def rug(x, y, w, h, c):
    tile = Image.new("RGBA", (24, 24), c)
    for u in range(24):
        for v in range(24):
            if room == 8 and x < 500:
                k = u < 12
            elif room == 8:
                k = (u + v) % 24 < 2 or (u - v) % 24 < 2
            else:
                k = (u + 3 * abs(v // 4 - 3)) % 24 < 10
            if k:
                tile.putpixel((u, v), shade(c, 19 if room == 8 and x >= 500 else 8))
    for j in range(0, h, 24):
        for i in range(0, w, 24):
            im.paste(tile.crop((0, 0, min(w - i, 24), min(h - j, 24))), (x + i, y + j))
    rect(x, y, w, h, None, shade(c, -22))
    rect(x + 3, y + 3, w - 6, h - 6, None, shade(c, 22))


def place(k, x, y, shadow=True):
    obj = props[k]
    w, h = obj.size
    if shadow:
        s = Image.new("RGBA", (w, 11))
        d = ImageDraw.Draw(s)
        if k.startswith("table-"):
            d.rectangle((0, 0, w - 1, 9), (40, 41, 66, 94))
            d.rectangle((3, 0, w - 3, 5), (42, 38, 68, 122))
        else:
            d.ellipse((0, 0, w - 1, 10), (39, 35, 67, 55))
        im.alpha_composite(s, (x, y + h - 7))
    put(k, x, y)
    if not k.startswith(("seat-", "pouf-", "armchair-")):
        items.append([k, ox + x, oy + y, w, h])


art = []
for room, info in enumerate(campus["rooms"]):
    ox, oy = info["origin"]
    source = json.loads(
        (src / "source" / Path(info["file"]).with_suffix(".json").name).read_text()
    )
    w, h = source["width"], source["height"]
    canvas(w, h)
    for j in range(85, h - 26, 9):
        for i in range(9, w - 9, 48):
            rect(i, j, min(48, w - 9 - i), min(9, h - 26 - j), "#e6d3c2")
            rect(i, j + 1, min(48, w - 9 - i), min(8, h - 27 - j), "#f2e5d7")
            rect(i + (j % 4) * 10, j, 1, min(9, h - 26 - j), "#e7d6c6")
    if room < 7:
        cols, rows = (5, 10) if room < 3 else (3, 5)
        for b in range(2):
            carpet = [
                "#a1b1b7",
                "#a9bdb4",
                "#b8b3d2",
                "#e7bc9f",
                "#adccc1",
                "#aab9dd",
                "#ddc99f",
            ][room]
            for j in range(0, rows, 2):
                rug(
                    69 + b * (w // 2 - 28),
                    114 + 109 * j,
                    cols * 80 + 12,
                    min(2, rows - j) * 109 - 8,
                    carpet,
                )
    elif room == 7:
        rug(99, 102, 330, 265, "#aab7ca")
        rug(504, 116, 204, 179, "#ebcca3")
    elif room == 8:
        rug(38, 113, 204, 179, "#939ed1")
        rug(504, 113, 204, 179, "#d9dcec")
        rug(272, 104, 202, 190, "#8ab6ab")
        rug(253, 333, 244, 123, "#dca87f")
        rug(42, 346, 184, 86, "#92b5b0")
        rug(530, 343, 180, 111, "#a7afca")
    else:
        for x in (52, 418):
            rug(x, 121, 264, 284, "#94abba" if room == 9 else "#d9b494")
    # Hand-inlaid thresholds: a circuit, an orbit and a wave for the three halls.
    if room < 3:
        for y in range(160, h - 90, 218):
            x = w // 2
            c = shade(colors[room], 32)
            for u in (-1, 1):
                line(x + u * 32, y, x + u * 60, y, "#dcbf9f")
                oval(x + u * 63 - 2, y - 2, 5, 5, c)
            if room == 0:
                rect(x - 10, y - 10, 21, 21, None, c)
                rect(x - 6, y - 6, 13, 13, None, c)
                for j in [-6, 0, 6]:
                    for u in (-1, 1):
                        line(x + j, y + 10 * u, x + j, y + 16 * u, c)
                        line(x + 10 * u, y + j, x + 16 * u, y + j, c)
            if room == 1:
                oval(x - 14, y - 14, 29, 29, None, c)
                oval(x - 21, y - 7, 43, 15, None, c)
                oval(x - 6, y - 6, 13, 13, c)
                oval(x + 11, y - 10, 5, 5, c)
            if room == 2:
                for j in range(-6, 7):
                    t = int(3 + 10 * abs(math.cos(j * 0.64)))
                    rect(x + j * 3, y - t, 2, t * 2, c)
    items = []
    blocks = []

    def fixture(stem, x, y, depth):
        place(stem, x, y)
        width, height = props[stem].size
        blocks.append([ox + x + 2, oy + y + height - depth, width - 4, depth])

    if room == 8:
        fixture("botanic-2", 46, 235, 16)
        fixture("orchids", 201, 235, 23)
        fixture("bamboo", 340, 88, 20)
        fixture("paddles", 286, 236, 22)
        fixture("botanic-1", 426, 233, 16)
        fixture("orchids", 515, 236, 23)
        fixture("botanic-1", 664, 235, 16)
        fixture("ember-lamp", 287, 331, 24)
        fixture("orchids", 430, 342, 23)
        fixture("coffee-board", 170, 317, 22)
        fixture("bamboo", 631, 302, 20)
    if room == 7:
        fixture("orchids", 516, 238, 23)
        fixture("bamboo", 609, 288, 19)
        fixture("coffee-board", 504, 369, 22)
    count = 0
    skip = False
    for k, x, y in source["props"]:
        if y + props[k].height <= 85:
            continue
        if k in ("desk", "oak") and [x + 40, y + 61] in source["workstations"]:
            n = [0, 12, 11, 5, 3, 1, 7, 10, 4, 13, 6, 2][
                (count + room * 5 + count // 10 * 3) % 12
            ]

            if room == 10:
                n = 8 + count % 2
            elif room == 9:
                n = [3, 13, 0, 2, 11, 1][count % 6]
            elif 3 <= room <= 6:
                n = [4, 6, 5, 7, 12, 11, 7, 5, 6][(count * 5 + room + count // 3) % 9]
            place(f"table-{int(k == 'oak')}-{n}", x, y - 21)
            count += 1
            skip = True
        elif k.startswith("chair"):
            if skip and (count + room * 2) % 4 == 2:
                place("ruck-" + str((count // 4 + room) % 4), x - 24, y + 1)
            place("seat-" + str(room), x, y)
            skip = False
        elif not skip:
            if room == 8 and k == "ping-pong":
                k = "rally"
            if room in (7, 8) and k == "oak" and x in (62, 562):
                k = "cafe-bar"
            if room in (7, 8) and k == "lamp" and y < 200:
                fixture("ember-lamp", x - 5, y - 17, 24)
                continue
            if k.startswith("plant"):
                k = "botanic-" + k[-1]
            if k == "aquarium":
                k = "reef"
            if k.startswith("beanbag"):
                k = "pouf-" + k[-1]
                if room == 7 or (room == 8 and x < 500):
                    k = "armchair-" + str(1 if room == 7 else 2 if y > 300 else 0)
            if k == "sofa":
                k = "banquette-" + str((x // 100) % 3)
            if k == "banquette-2" and room == 8:
                k = "nap-club"
            if k.startswith("banquette") and (room == 7 or x < 200):
                k = "honey-sofa"
            if k == "coffee" and room == 8 and x == 374:
                continue
            if k == "shelf":
                k = "collection-" + str((room + y // 109) % 3)
            if k == "tea-table":
                k = "study-table" if room == 8 and y > 300 else "round-table"
            place(k, x, y, k not in ("coffee", "books", "laptop", "lamp"))
    name = Path(info["file"]).name
    im.save(out / name)
    art.append(dict(file=name, left=ox, top=oy, items=items, blocks=blocks))
(out / "plan.json").write_text(json.dumps(art, separators=(",", ":")) + "\n")
