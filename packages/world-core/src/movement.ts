import { footFits } from './collision.ts'
import type { CampusMap, Facing } from './map.ts'

export const WALK_SPEED = 210 // px per second at native scale
export const SIM_HZ = 60 // client fixed step; the world server begins at 20 Hz with the same function

export interface Body {
  x: number
  y: number
  facing: Facing
  moving: boolean
}

export interface MoveInput {
  /** -1..1 each; normalized so diagonals are not faster */
  dx: number
  dy: number
}

export function normalizeInput(dx: number, dy: number): MoveInput {
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return { dx: 0, dy: 0 }
  // analog sticks may be shorter than 1; never longer
  const k = len > 1 ? 1 / len : 1
  return { dx: dx * k, dy: dy * k }
}

export function facingFor(dx: number, dy: number, prev: Facing): Facing {
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return prev
  if (Math.abs(dx) > Math.abs(dy) + 1e-6) return dx < 0 ? 'left' : 'right'
  return dy < 0 ? 'up' : 'down'
}

/**
 * Deterministic step with axis-separated sliding. A position is only ever
 * accepted if the foot fits there; sub-steps keep travel continuous so a fast
 * step can never tunnel through a wall.
 */
export function step(map: CampusMap, body: Body, input: MoveInput, dt: number, speed = WALK_SPEED): Body {
  const { dx, dy } = normalizeInput(input.dx, input.dy)
  if (dx === 0 && dy === 0) return body.moving ? { ...body, moving: false } : body
  const dist = speed * dt
  const sub = Math.max(1, Math.ceil(dist / 2))
  let x = body.x, y = body.y
  const sx = (dx * dist) / sub, sy = (dy * dist) / sub
  let moved = false
  for (let k = 0; k < sub; k++) {
    if (sx !== 0 && footFits(map, x + sx, y)) { x += sx; moved = true }
    if (sy !== 0 && footFits(map, x, y + sy)) { y += sy; moved = true }
  }
  return { x, y, facing: facingFor(dx, dy, body.facing), moving: moved }
}
