"""Generate original enamel wayfinding signs. Run with Pillow, then pnpm assets."""

import json
from pathlib import Path
from PIL import Image, ImageDraw

assets = Path(__file__).resolve().parents[2] / "assets"
src = assets / "zenith/campus-v3"
out = assets / "revisions/signs"
out.mkdir(parents=True, exist_ok=True)
campus = json.loads((src / "campus.json").read_text())
layer = Image.open(src / "layers/buildings.png")
# Seven rows per character, one hexadecimal number per row. Narrow I and 1.
letters = {
    "A": "0e11111f111111",
    "B": "1e11111e11111e",
    "C": "0f10101010100f",
    "D": "1e11111111111e",
    "E": "1f10101e10101f",
    "F": "1f10101e101010",
    "G": "0f10101711110f",
    "H": "1111111f111111",
    "I": "07020202020207",
    "K": "11121418141211",
    "L": "1010101010101f",
    "M": "111b1515111111",
    "N": "11191515131111",
    "O": "0e11111111110e",
    "P": "1e11111e101010",
    "R": "1e11111e141211",
    "S": "0f10100e01011e",
    "T": "1f040404040404",
    "U": "1111111111110e",
    "V": "11111111110a04",
    "Z": "1f01020408101f",
    "0": "0e11131519110e",
    "1": "02060202020207",
    "2": "1e01010e10101f",
    "3": "1e01010e01011e",
    "4": "02060a121f0202",
    " ": "00000000000000",
}
# Wider double-stroke display type for the arch.
display = {
    "Z": "7f7f070e1c38707f7f",
    "E": "7f7f60607c60607f7f",
    "N": "6373737b6b6f676763",
    "I": "3f3f0c0c0c0c0c3f3f",
    "T": "ffff18181818181818",
    "H": "636363637f63636363",
    "S": "3e7f60603e03037f3e",
    "C": "1f3f70606060703f1f",
    "O": "3e7f63636363637f3e",
    "L": "606060606060607f7f",
    "F": "7f7f60607c60606060",
    "A": "1c3e6363637f7f6363",
    " ": "000000000000000000",
}
dark = "#172440"
navy = "#233655"
edge = "#516886"
gold = "#ffcb6a"
white = "#fff5d9"


def lettering(draw, title, cx, cy, gate=False):
    font = display if gate else letters
    rows = [bytes.fromhex(font[c]) for c in title.upper()]
    widths = [max(r).bit_length() or (4 if gate else 3) for r in rows]
    gap = 2
    x = cx - (sum(widths) * 2 + (len(rows) - 1) * gap) // 2
    y = cy - len(rows[0])
    left = x
    for glyph, w in zip(rows, widths):
        for j, bits in enumerate(glyph):
            for k in range(w):
                if bits & (1 << (w - 1 - k)):
                    u, v = x + 2 * k, y + 2 * j
                    draw.rectangle((u, v + 1, u + 1, v + 2), dark)
                    draw.rectangle((u, v, u + 1, v + 1), white)
        x += w * 2 + gap
    return left


def border(d, x, y, w, h, accent):
    d.rounded_rectangle((x, y, x + w - 1, y + h - 1), 7, dark)
    d.rounded_rectangle((x + 1, y + 1, x + w - 2, y + h - 4), 6, navy)
    d.line((x + 8, y + 1, x + w - 9, y + 1), edge)
    # One recessed colour tab identifies the area.
    d.rounded_rectangle(
        (x + w // 2 - 12, y + h - 5, x + w // 2 + 11, y + h - 3), 1, accent
    )


gate = Image.open(src / "outdoors/main-gate.png").convert("RGBA")
d = ImageDraw.Draw(gate)
border(d, 27, 0, 374, 61, gold)
left = lettering(d, "Zenith School of AI", 214, 30, True)
assert left >= 73, left
for x in (48, 378):
    d.ellipse((x - 2, 28, x + 2, 32), gold)
gate.save(out / "main-gate.png")

patches = []
for room in campus["rooms"]:
    name = room["name"]
    title = {
        "Leighton": "LeCun",
        "Bencho": "Bengio",
        "Zenith Office": "Main Office",
    }.get(name, name).replace("Focus Pod ", "Pod 0")
    x, y = room["door"][0] - 94, room["origin"][1] + 12
    im = Image.new("RGBA", (188, 37), layer.getpixel((x + 94, y - 2)))
    d = ImageDraw.Draw(im)
    accent = (
        "#89ddce"
        if title.startswith("Pod")
        else "#ffb398"
        if title.endswith("Lab")
        else gold
    )
    border(d, 2, 0, 184, 37, accent)
    margin = lettering(d, title, 94, 18)
    assert margin >= 10, title
    file = Path(room["file"]).name
    im.save(out / file)
    patches.append(
        dict(room=name, text=title, file=file, left=x, top=y, width=188, height=37)
    )
(out / "signs.json").write_text(
    json.dumps(dict(renderer="Zenith pixel lettering", patches=patches), indent=2)
    + "\n"
)
