# Zenith School of AI • Huddle asset pack 02

Use rooms/*.png directly as backgrounds at integer zoom with pixelated sampling. Each JSON lists prop placements [filename stem, left, top] in draw order and workstation centers [x,y] from the top left in native pixels. Props are already baked into the backgrounds. Floors, rugs, walls, signs and shadows are drawn in spaces.py. Capacity is null where none was specified. Layouts are design concepts. No collision, navigation or meeting logic is included.

Use avatar.mjs in a browser or Node. No runtime dependencies.
```js
import {avatar, svg, choices} from './avatar.mjs'
const look = avatar('student-42', {style:'waves', outfit:'hoodie', gear:'id', face:'freckles'})
const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(look,'right',1))
```
Store the look as JSON. Use choices to populate customization controls. Seeded generation alone does not guarantee uniqueness. Use roster.json indices for the included distinct examples. This roster replaces v1 defaults.

sheets/0.png through sheets/339.png contain transparent 32 × 40 cells. Rows face down, left, right and up. Idle at column zero. Loop columns 0–3 at 120 ms each when walking. Foot anchor (16,38).

To rebuild from this folder with Node and Python, install sharp via npm and Pillow via pip. Run node build.mjs then python spaces.py. This overwrites generated files. campus.png previews the roster. lounge.png shows example occupants, separate from the empty Innovation Lab room.
