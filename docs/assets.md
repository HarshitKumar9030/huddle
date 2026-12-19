# Assets

## Sources

| Archive | SHA-256 | Used for |
|---|---|---|
| Zenith-Campus-v3.zip | `736eafad…73084` | Campus ground, buildings, gardens layers; outdoor sprites; room source JSON; `campus.json` |
| Zenith-Huddle-v2.zip | `1e792d98…8dda3` | 340 avatar sheets, `roster.json`, `avatar.mjs`, prop sprites (alpha masks for occluders) |

V1 is archival and not used. Only the files the runtime or the pipeline needs are vendored into `assets/zenith/`, listed with hashes in `assets/zenith/SHA256SUMS`; the pipeline refuses to run if any of them changed. The originals in Downloads and in Pier `huddle/assets` are untouched.

## What the pipeline does (`tools/map-pipeline/build.mjs`)

1. Verifies `ground + buildings + gardens` reproduces `zenith.png` exactly.
2. Applies sign revisions (below) to the buildings layer.
3. Composites ground + buildings **once** and splits it into 16 chunks of 1024². Baked desks are never drawn again.
4. Draws gardens (trees, benches, lanterns, flowerbeds, fountain, gate) as individual y-sorted sprites, so the gate arch and tree canopies occlude correctly. Footprints for collision are authored per sprite.
5. Builds furniture **occluder masks**: for every furniture group, the baked pixels under the prop's alpha are cut out of the composite and sorted by the furniture's base line. They are pixel-identical to the art and only matter when an avatar stands behind a desk.
6. Authors collision at 4 px (walls, door gaps, desks and props, pond and bridge, fence, gate pillars, outdoor footprints), seals unreachable pockets, and writes zones, thresholds, seats (global = room origin + local), landmarks and capacities.
7. Emits a versioned manifest (`zenith-3.1-<hash>`), minimap, room thumbnails and the arrival image.

Sampling is nearest-neighbour everywhere in the world; the minimap and thumbnails use Lanczos.

## Spaces and IDs

| ID (stable) | Displayed | Sign | Capacity | Seats |
|---|---|---|---|---|
| `leighton` | LeCun | LeCun (revised) | 100 | 100 desks |
| `bencho` | Bengio | Bengio (revised) | 100 | 100 desks |
| `hinton` | Hinton | Hinton | 100 | 100 desks |
| `focus-pod-1`…`4` | Focus Pod 1–4 | Pod 01–04 | 30 each | 30 desks each |
| `main-office` (source slug `zenith-office`) | Main Office | Main Office | configurable | 6 desks + 4 lounge |
| `innovation-lab` | Innovation Lab | Innovation Lab | configurable | 11 lounge (beanbags, chair) |
| `neural-lab` | Neural Lab | Neural Lab | configurable | 12 desks |
| `makers-lab` | Makers Lab | Makers Lab | configurable | 12 desks |

420 capacity-defined seats (builder rooms and pods) plus 30 office and lab workstations and 15 authored lounge seats: 465 in total. Drawn furniture is not treated as capacity; the numeric limits above count every occupant, staff included, and a separately approved staff allowance defaults to 0.

## Signage reconciliation

- V2 room art carried a two-line plaque “ZENITH SCHOOL OF AI / ROOM NAME”. V3 replaced every plaque with a concise sign; the full school name appears only on the entrance gate.
- “Zenith Office” (source) is displayed and signed “Main Office”; the source slug stays `zenith-office`, the product ID is `main-office`.
- Pods are signed “Pod 01”…“Pod 04” and displayed “Focus Pod 1”…“4”.
- **Revision 2026-12-18:** at the owner's request Leighton is displayed as **LeCun** and Bencho as **Bengio**. `tools/map-pipeline/signs.py` redraws those two plaques with the exact drawing code and font from `campus.py` (it first re-renders all eleven original signs and requires a pixel-exact match) and saves only the plaques in `assets/revisions/signs/`. IDs `leighton` and `bencho` are unchanged.

## Rights

The Zenith artwork was made for this project. The owner licensed it CC BY 4.0 on 2026-12-19 (see `assets/LICENSE.md`).
