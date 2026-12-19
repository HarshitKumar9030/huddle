import type { CampusMap, RoomDef, ZoneDef } from './map.ts'

export const GROUNDS: ZoneDef = { id: 'grounds', name: 'Campus grounds', kind: 'garden', audio: 'open', priority: 0 }

function contains(z: ZoneDef, x: number, y: number): boolean {
  if (z.rect) {
    const [rx, ry, rw, rh] = z.rect
    return x >= rx && x < rx + rw && y >= ry && y < ry + rh
  }
  if (z.ellipse) {
    const [cx, cy, a, b] = z.ellipse
    return ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1
  }
  return false
}

/** Highest-priority zone at a foot position: room > threshold > outdoor area > grounds. */
export function zoneAt(map: CampusMap, x: number, y: number): ZoneDef {
  for (const z of map.zonesByPriority) if (contains(z, x, y)) return z
  return GROUNDS
}

/** Room whose interior contains the point (thresholds are not inside). */
export function roomAt(map: CampusMap, x: number, y: number): RoomDef | null {
  for (const r of map.manifest.rooms) {
    const [ix, iy, iw, ih] = r.interior
    if (x >= ix && x < ix + iw && y >= iy && y < iy + ih) return r
  }
  return null
}
