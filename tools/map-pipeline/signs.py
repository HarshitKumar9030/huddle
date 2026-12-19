"""Room sign revisions for the V3 campus art.

Re-draws a building's plaque with exactly the drawing code campus.py used
(same plaque, star, gold rule and Pillow default font) and saves only the
plaque as a patch. build.mjs composites the patches over layers/buildings.png;
the vendored originals stay untouched.

    python3 -m venv .venv && .venv/bin/pip install pillow
    .venv/bin/python tools/map-pipeline/signs.py

The script first re-renders every existing sign and requires a pixel-exact
match with the original layer, so a font or Pillow difference is caught
instead of shipping a mismatched sign.
"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[2]
V3 = ROOT / 'assets/zenith/campus-v3'
OUT = ROOT / 'assets/revisions/signs'
K = '#293955'; W = '#fff4ce'; gold = '#ffbe58'

# room source name -> new sign text. Internal room ids never change.
REVISIONS = {'Leighton': 'LeCun', 'Bencho': 'Bengio'}

campus = json.loads((V3 / 'campus.json').read_text())
layer = Image.open(V3 / 'layers/buildings.png').convert('RGBA')


def plaque(room, text):
    """Return (patch, left, top) for a room's sign, drawn like campus.py."""
    x0, y0 = room['origin']
    cx = room['door'][0] - x0
    left, top, w, h = x0 + cx - 94, y0 + 12, 188, 37
    bg = layer.getpixel((x0 + cx, y0 + 10))
    im = Image.new('RGBA', (w, h))
    g = ImageDraw.Draw(im)
    ox = cx - 94  # room-local x of patch origin
    q = lambda x, y, ww, hh: (x - ox, y - 12, x - ox + ww - 1, y - 12 + hh - 1)
    g.rectangle(q(cx - 94, 12, 188, 37), bg)
    g.rounded_rectangle(q(cx - 90, 12, 180, 37), 7, K)
    g.rectangle(q(cx - 73, 46, 146, 2), gold)
    sx, sy, a = cx - 73 - ox, 30 - 12, 9
    g.polygon([(sx, sy - a), (sx + 2, sy - 2), (sx + a, sy), (sx + 2, sy + 2), (sx, sy + a), (sx - 2, sy + 2), (sx - a, sy), (sx - 2, sy - 2)], gold)
    font = ImageFont.load_default(size=18)
    g.text((cx + 9 - ox, 29 - 12), text, anchor='mm', font=font, fill=W, stroke_width=1, stroke_fill=W)
    return im, left, top


def sign_text(name):
    return name.replace('Zenith Office', 'Main Office').replace('Focus Pod ', 'Pod 0')


# 1. prove the renderer matches the original art
for room in campus['rooms']:
    im, left, top = plaque(room, sign_text(room['name']))
    orig = layer.crop((left, top, left + im.width, top + im.height))
    if im.tobytes() != orig.tobytes():
        diff = sum(a != b for a, b in zip(im.tobytes(), orig.tobytes()))
        raise SystemExit(f"Renderer does not reproduce the '{room['name']}' sign ({diff} bytes differ). Check the Pillow version.")
print(f"verified: re-rendered {len(campus['rooms'])} original signs pixel for pixel")

# 2. write patches
OUT.mkdir(parents=True, exist_ok=True)
manifest = []
for room in campus['rooms']:
    if room['name'] not in REVISIONS:
        continue
    text = REVISIONS[room['name']]
    im, left, top = plaque(room, text)
    slug = Path(room['file']).stem
    im.save(OUT / f'{slug}.png')
    manifest.append({'room': room['name'], 'text': text, 'file': f'{slug}.png', 'left': left, 'top': top, 'width': im.width, 'height': im.height})
(OUT / 'signs.json').write_text(json.dumps({'renderer': 'Pillow ' + Image.__version__ + ' load_default(18)', 'patches': manifest}, indent=1))
print('wrote', [m['text'] for m in manifest])
