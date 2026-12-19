import type { CampusMap } from './map.ts'

/** True when the 4 px collision cell containing (x, y) is blocked or out of bounds. */
export function isBlockedPoint(map: CampusMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true
  const i = Math.floor(x / map.cell)
  const j = Math.floor(y / map.cell)
  return map.blocked[j * map.gw + i] === 1
}

/**
 * True when the foot collider (small box around the feet, separate from the
 * 32 × 40 visual bounds) fits at (x, y) without overlapping a blocked cell.
 */
export function footFits(map: CampusMap, x: number, y: number): boolean {
  const { halfWidth: hw, halfHeight: hh } = map.manifest.foot
  const x0 = x - hw, x1 = x + hw - 0.001, y0 = y - hh, y1 = y + hh - 0.001
  if (x0 < 0 || y0 < 0 || x1 >= map.width || y1 >= map.height) return false
  const c = map.cell
  const i0 = Math.floor(x0 / c), i1 = Math.floor(x1 / c), j0 = Math.floor(y0 / c), j1 = Math.floor(y1 / c)
  for (let j = j0; j <= j1; j++) {
    const row = j * map.gw
    for (let i = i0; i <= i1; i++) if (map.blocked[row + i] === 1) return false
  }
  return true
}

/** Sweep test: can the foot travel in a straight line from a to b? */
export function lineFits(map: CampusMap, ax: number, ay: number, bx: number, by: number, step = 2): boolean {
  const dx = bx - ax, dy = by - ay
  const len = Math.hypot(dx, dy)
  const n = Math.max(1, Math.ceil(len / step))
  for (let k = 0; k <= n; k++) {
    const t = k / n
    if (!footFits(map, ax + dx * t, ay + dy * t)) return false
  }
  return true
}
