import { footFits, lineFits } from './collision.ts'
import type { CampusMap, SeatDef } from './map.ts'

/** Nearest seat within radius of the foot position, optionally skipping taken seats. */
export function seatNear(map: CampusMap, x: number, y: number, radius = map.manifest.interaction.seatRadius, isTaken?: (id: string) => boolean): SeatDef | null {
  let best: SeatDef | null = null
  let bd = radius * radius
  for (const s of map.manifest.seats) {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2
    if (d <= bd && !(isTaken && isTaken(s.id))) {
      bd = d
      best = s
    }
  }
  return best
}

const SEAT_CLEAR = 14

/**
 * A free spot next to a seat to stand up into: walkable, not on another seat,
 * not occupied, and reachable from the seat in a straight sweep.
 */
export function standSpot(map: CampusMap, seat: SeatDef, isOccupied: (x: number, y: number) => boolean = () => false): [number, number] | null {
  const candidates: [number, number][] = []
  // prefer the aisle behind the chair, then the sides, then a widening ring
  for (const r of [26, 34, 44, 56]) {
    candidates.push([seat.x, seat.y + r], [seat.x - r, seat.y], [seat.x + r, seat.y], [seat.x - r, seat.y + r], [seat.x + r, seat.y + r], [seat.x, seat.y - r])
  }
  for (const [x, y] of candidates) {
    if (!footFits(map, x, y)) continue
    if (map.manifest.seats.some((s) => s.id !== seat.id && Math.abs(s.x - x) < SEAT_CLEAR && Math.abs(s.y - y) < SEAT_CLEAR)) continue
    if (isOccupied(x, y)) continue
    if (!lineFits(map, seat.x, seat.y, x, y)) continue
    return [x, y]
  }
  return null
}
