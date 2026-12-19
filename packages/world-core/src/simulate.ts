import type { CampusMap } from './map.ts'
import { SIM_HZ, WALK_SPEED, step, type Body } from './movement.ts'
import { steer } from './nav.ts'

export interface WalkResult {
  arrived: boolean
  x: number
  y: number
  ticks: number
  seconds: number
  /** largest single-tick displacement; must never exceed speed × dt */
  maxStep: number
  stuckAt: [number, number] | null
}

/**
 * Drive a body along waypoints with the real movement integrator at the fixed
 * client rate. Used by tests and the route audit so a route only counts when
 * the same physics a player uses can actually walk it.
 */
export function walkPath(map: CampusMap, start: Body, waypoints: [number, number][], maxSeconds = 120): WalkResult {
  const dt = 1 / SIM_HZ
  const path = waypoints.map((p) => [p[0], p[1]] as [number, number])
  let body = { ...start }
  let maxStep = 0
  let still = 0
  const maxTicks = Math.ceil(maxSeconds * SIM_HZ)
  for (let t = 0; t < maxTicks; t++) {
    const s = steer(body.x, body.y, path)
    if (s.done) return { arrived: true, x: body.x, y: body.y, ticks: t, seconds: t * dt, maxStep, stuckAt: null }
    // final approach: don't overshoot a waypoint closer than one tick of travel
    const next = path[0]!
    const remain = Math.hypot(next[0] - body.x, next[1] - body.y)
    const speed = Math.min(WALK_SPEED, remain / dt)
    const nb = step(map, body, s, dt, speed)
    const moved = Math.hypot(nb.x - body.x, nb.y - body.y)
    maxStep = Math.max(maxStep, moved)
    still = moved < 0.05 ? still + 1 : 0
    body = nb
    if (still > 30) return { arrived: false, x: body.x, y: body.y, ticks: t, seconds: t * dt, maxStep, stuckAt: [body.x, body.y] }
  }
  return { arrived: false, x: body.x, y: body.y, ticks: maxTicks, seconds: maxSeconds, maxStep, stuckAt: [body.x, body.y] }
}
