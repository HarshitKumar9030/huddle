# Route audit — zenith-3.1-313ddfff51

Generated 2026-12-19T04:26:58.146Z in 2.3 s. Every route below was walked tick by tick with the player movement integrator (60 Hz, 210 px/s, foot collider 10×6 px). Nothing is teleported.

**Result: PASS**

## Entrances (gate → inside → gate)

| Room | Door | In | s | Out | s |
|---|---|---|---|---|---|
| LeCun | 776, 1392 | ok | 15.5 | ok | 15.3 |
| Bengio | 2048, 1392 | ok | 12.1 | ok | 12.1 |
| Hinton | 3320, 1392 | ok | 15.1 | ok | 15.5 |
| Focus Pod 1 | 532, 2374 | ok | 11.4 | ok | 11.3 |
| Focus Pod 2 | 1372, 2374 | ok | 8.5 | ok | 8.5 |
| Focus Pod 3 | 2724, 2374 | ok | 8.5 | ok | 8.6 |
| Focus Pod 4 | 3564, 2374 | ok | 11.1 | ok | 11.5 |
| Main Office | 532, 3246 | ok | 8.5 | ok | 8.5 |
| Innovation Lab | 1372, 3246 | ok | 4.5 | ok | 4.6 |
| Neural Lab | 2724, 3246 | ok | 4.6 | ok | 4.6 |
| Makers Lab | 3564, 3246 | ok | 8.2 | ok | 8.5 |

## Gate arch

Walk out beneath the arch: ok; walk back in: ok. Arch sign bottom y = 3949; a standing avatar at the gate point has its head at y ≈ 3962, so it passes beneath the sign and is occluded only while north of the pillar line.

## Seats

465 of 465 seats reachable from the gate (420 capacity-defined seats in builder rooms and pods; the rest are office and lab workstations plus authored lounge seats). 465 have a free stand-up spot.

| Room | Seats | Reachable |
|---|---|---|
| leighton | 100 | 100 |
| bencho | 100 | 100 |
| hinton | 100 | 100 |
| focus-pod-1 | 30 | 30 |
| focus-pod-2 | 30 | 30 |
| focus-pod-3 | 30 | 30 |
| focus-pod-4 | 30 | 30 |
| main-office | 10 | 10 |
| innovation-lab | 11 | 11 |
| neural-lab | 12 | 12 |
| makers-lab | 12 | 12 |

No inaccessible seats.

Longest walks: leighton:d001 22.1s, leighton:d055 21.9s, leighton:d002 21.7s.
