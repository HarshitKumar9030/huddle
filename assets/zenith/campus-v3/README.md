Zenith School of AI • campus 03

zenith.png is the native 4096 × 4096 campus. Use nearest-neighbour scaling. overview.png is a reduced preview. entrance.png and quad.png show details.

Stack layers/ground.png, buildings.png and gardens.png in that order. The gate arch is part of gardens.png. Use outdoors/main-gate.png separately when drawing characters beneath it.

campus.json uses pixels from the upper left. Door coordinates are threshold centres. Paths are [left, top, width, height, tile]. Outdoor placements are [sprite stem, left, top]. Source holds unmodified V2 rooms and their local prop and workstation coordinates. Rooms holds updated artwork. V2 props and characters are available in the separate V2 pack.

Run python campus.py with Pillow to regenerate, then python verify.py to check layer composition and gate access to each threshold on a 4 px grid with clearance. This is static art. Route checks cover exterior paths and doorways only. The site layout and grounds are conceptual.
