import { footFits, lineFits } from './collision.ts'
import type { CampusMap, RoomDef } from './map.ts'
import { roomAt } from './zones.ts'

export const NAV = 8 // navigation node spacing (px)

export interface NavGrid {
  nw: number
  nh: number
  walk: Uint8Array
  /** connected component label per node, 0 = none */
  comp: Int32Array
}

const cache = new WeakMap<CampusMap, NavGrid>()

export function navGrid(map: CampusMap): NavGrid {
  const hit = cache.get(map)
  if (hit) return hit
  const nw = Math.floor(map.width / NAV), nh = Math.floor(map.height / NAV)
  const walk = new Uint8Array(nw * nh)
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) walk[j * nw + i] = footFits(map, i * NAV + NAV / 2, j * NAV + NAV / 2) ? 1 : 0
  const comp = new Int32Array(nw * nh)
  const q = new Int32Array(nw * nh)
  let label = 0
  for (let s = 0; s < walk.length; s++) {
    if (!walk[s] || comp[s]) continue
    label++
    let h = 0, t = 0
    q[t++] = s
    comp[s] = label
    while (h < t) {
      const c = q[h++]!, i = c % nw, j = (c / nw) | 0
      for (let d = 0; d < 4; d++) {
        const a = i + (d === 0 ? 1 : d === 1 ? -1 : 0), b = j + (d === 2 ? 1 : d === 3 ? -1 : 0)
        if (a < 0 || b < 0 || a >= nw || b >= nh) continue
        const n = b * nw + a
        if (walk[n] && !comp[n] && lineFits(map, i * NAV + 4, j * NAV + 4, a * NAV + 4, b * NAV + 4, 2)) {
          comp[n] = label
          q[t++] = n
        }
      }
    }
  }
  const g = { nw, nh, walk, comp }
  cache.set(map, g)
  return g
}

const nodeOf = (x: number, y: number) => [Math.floor(x / NAV), Math.floor(y / NAV)] as const
const center = (i: number) => i * NAV + NAV / 2

export type RouteFailure = 'outside-campus' | 'wall' | 'furniture' | 'obstacle' | 'unreachable' | 'room-unavailable' | 'start-blocked'

export interface RouteResult {
  ok: boolean
  /** smoothed waypoints, excluding the start, ending at goal */
  path: [number, number][]
  goal: [number, number] | null
  /** set when the requested point could not be used as-is */
  adjusted: RouteFailure | null
  failure: RouteFailure | null
  message: string
  expanded: number
}

export interface RouteOptions {
  /** rooms the caller may not enter (full, locked, forbidden); treated as walls */
  forbiddenRooms?: ReadonlySet<string>
  /** how far to look for an open spot when the target is blocked (px) */
  snapRadius?: number
}

export const FAILURE_TEXT: Record<RouteFailure, string> = {
  'outside-campus': 'That spot is outside the campus.',
  wall: 'That is a wall.',
  furniture: 'That is furniture.',
  obstacle: 'Something is in the way there.',
  unreachable: 'There is no walkable route to that spot.',
  'room-unavailable': 'That room is not available to you right now.',
  'start-blocked': 'You are standing somewhere unexpected. Recenter and try again.',
}

function insideCampus(map: CampusMap, x: number, y: number): boolean {
  const g = map.manifest.gate.passage
  if (x >= g[0] && x < g[0] + g[2] && y >= g[1] && y < g[1] + g[3]) return true
  return x >= 64 && x < 4032 && y >= 112 && y < 3930
}

function classifyBlocked(map: CampusMap, x: number, y: number): RouteFailure {
  if (!insideCampus(map, x, y)) return 'outside-campus'
  for (const r of map.manifest.rooms) {
    const [bx, by, bw, bh] = r.bounds
    if (x >= bx && x < bx + bw && y >= by && y < by + bh) {
      const [ix, iy, iw, ih] = r.interior
      return x >= ix && x < ix + iw && y >= iy && y < iy + ih ? 'furniture' : 'wall'
    }
  }
  return 'obstacle'
}

function inRoomBounds(r: RoomDef, x: number, y: number) {
  const [bx, by, bw, bh] = r.bounds
  // include the threshold apron so the route stops outside the doorway
  return x >= bx && x < bx + bw && y >= by && y < by + bh + 18
}

class Heap {
  ids: Int32Array
  f: Float64Array
  n = 0
  constructor(cap: number) {
    this.ids = new Int32Array(cap)
    this.f = new Float64Array(cap)
  }
  push(id: number, f: number) {
    let i = this.n++
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.f[p]! <= f) break
      this.ids[i] = this.ids[p]!
      this.f[i] = this.f[p]!
      i = p
    }
    this.ids[i] = id
    this.f[i] = f
  }
  pop(): number {
    const top = this.ids[0]!
    const id = this.ids[--this.n]!, f = this.f[this.n]!
    let i = 0
    for (;;) {
      let c = 2 * i + 1
      if (c >= this.n) break
      if (c + 1 < this.n && this.f[c + 1]! < this.f[c]!) c++
      if (this.f[c]! >= f) break
      this.ids[i] = this.ids[c]!
      this.f[i] = this.f[c]!
      i = c
    }
    this.ids[i] = id
    this.f[i] = f
    return top
  }
}

/** Nearest walkable node in component `comp` within radius px of (x, y). */
export function nearestOpen(map: CampusMap, x: number, y: number, comp: number, radius: number, ok?: (i: number, j: number) => boolean): [number, number] | null {
  const g = navGrid(map)
  const [ci, cj] = nodeOf(x, y)
  const R = Math.ceil(radius / NAV)
  let best: [number, number] | null = null, bd = Infinity
  for (let j = cj - R; j <= cj + R; j++)
    for (let i = ci - R; i <= ci + R; i++) {
      if (i < 0 || j < 0 || i >= g.nw || j >= g.nh) continue
      const n = j * g.nw + i
      if (!g.walk[n] || g.comp[n] !== comp) continue
      if (ok && !ok(i, j)) continue
      const d = (center(i) - x) ** 2 + (center(j) - y) ** 2
      if (d < bd && d <= radius * radius) { bd = d; best = [i, j] }
    }
  return best
}

export function componentAt(map: CampusMap, x: number, y: number): number {
  const g = navGrid(map)
  const [i, j] = nodeOf(x, y)
  if (i < 0 || j < 0 || i >= g.nw || j >= g.nh) return 0
  const n = j * g.nw + i
  if (g.walk[n]) return g.comp[n]!
  const near = nearestOpenAny(map, x, y, 12)
  return near ? g.comp[near[1] * g.nw + near[0]]! : 0
}

function nearestOpenAny(map: CampusMap, x: number, y: number, radius: number): [number, number] | null {
  const g = navGrid(map)
  const [ci, cj] = nodeOf(x, y)
  const R = Math.ceil(radius / NAV)
  let best: [number, number] | null = null, bd = Infinity
  for (let j = cj - R; j <= cj + R; j++)
    for (let i = ci - R; i <= ci + R; i++) {
      if (i < 0 || j < 0 || i >= g.nw || j >= g.nh) continue
      if (!g.walk[j * g.nw + i]) continue
      if (!lineFits(map, x, y, center(i), center(j))) continue
      const d = (center(i) - x) ** 2 + (center(j) - y) ** 2
      if (d < bd) { bd = d; best = [i, j] }
    }
  return best
}

/**
 * Find a walkable route for the foot collider from (sx, sy) to (tx, ty).
 * Never returns a path segment the foot cannot sweep along.
 */
export function findPath(map: CampusMap, sx: number, sy: number, tx: number, ty: number, opts: RouteOptions = {}): RouteResult {
  const g = navGrid(map)
  const fail = (failure: RouteFailure, expanded = 0): RouteResult => ({ ok: false, path: [], goal: null, adjusted: null, failure, message: FAILURE_TEXT[failure], expanded })
  const forbidden = opts.forbiddenRooms && opts.forbiddenRooms.size ? map.manifest.rooms.filter((r) => opts.forbiddenRooms!.has(r.id)) : []
  const allowedNode = (i: number, j: number) => !forbidden.some((r) => inRoomBounds(r, center(i), center(j)))

  // start node: nearest node the foot can reach in a straight line
  const start = nearestOpenAny(map, sx, sy, 16)
  if (!start) return fail('start-blocked')
  const comp = g.comp[start[1] * g.nw + start[0]]!

  // goal resolution
  let adjusted: RouteFailure | null = null
  let goal: [number, number] = [tx, ty]
  let goalNode: [number, number] | null = null
  const targetRoom = roomAt(map, tx, ty)
  if (targetRoom && forbidden.some((r) => r.id === targetRoom.id)) return fail('room-unavailable')
  if (!insideCampus(map, tx, ty)) {
    adjusted = 'outside-campus'
  } else if (!footFits(map, tx, ty)) {
    adjusted = classifyBlocked(map, tx, ty)
  } else {
    goalNode = nearestOpenAny(map, tx, ty, 16)
    if (!goalNode || g.comp[goalNode[1] * g.nw + goalNode[0]] !== comp || !allowedNode(goalNode[0], goalNode[1])) {
      goalNode = null
      adjusted = 'unreachable'
    }
  }
  if (!goalNode) {
    const radius = opts.snapRadius ?? (adjusted === 'outside-campus' ? 0 : 72)
    const snap = radius > 0 ? nearestOpen(map, tx, ty, comp, radius, allowedNode) : null
    if (!snap) return fail(adjusted ?? 'unreachable')
    goalNode = snap
    goal = [center(snap[0]), center(snap[1])]
  }

  // A* (octile, no corner cutting)
  const N = g.nw * g.nh
  const gs = new Float32Array(N).fill(Infinity)
  const came = new Int32Array(N).fill(-1)
  const closed = new Uint8Array(N)
  const heap = new Heap(N)
  const s = start[1] * g.nw + start[0], t = goalNode[1] * g.nw + goalNode[0]
  const [gi, gj] = goalNode
  const h = (i: number, j: number) => {
    const dx = Math.abs(i - gi), dy = Math.abs(j - gj)
    return (dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy)) * 1.0001
  }
  gs[s] = 0
  heap.push(s, h(start[0], start[1]))
  let expanded = 0
  let found = false
  while (heap.n) {
    const c = heap.pop()
    if (closed[c]) continue
    closed[c] = 1
    expanded++
    if (c === t) { found = true; break }
    const i = c % g.nw, j = (c / g.nw) | 0
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue
        const a = i + di, b = j + dj
        if (a < 0 || b < 0 || a >= g.nw || b >= g.nh) continue
        const n = b * g.nw + a
        if (!g.walk[n] || closed[n] || g.comp[n] !== comp) continue
        if (di && dj && (!g.walk[j * g.nw + a] || !g.walk[b * g.nw + i])) continue
        if (forbidden.length && !allowedNode(a, b)) continue
        const ng = gs[c]! + (di && dj ? Math.SQRT2 : 1)
        if (ng < gs[n]!) {
          gs[n] = ng
          came[n] = c
          heap.push(n, ng + h(a, b))
        }
      }
  }
  if (!found) return fail(adjusted === 'outside-campus' ? 'outside-campus' : 'unreachable', expanded)

  // reconstruct
  const nodes: [number, number][] = []
  for (let c = t; c !== -1; c = came[c]!) nodes.push([center(c % g.nw), center((c / g.nw) | 0)])
  nodes.reverse()
  nodes.push(goal)
  // string pulling from the true start
  const path: [number, number][] = []
  let cx = sx, cy = sy
  let k = 0
  while (k < nodes.length) {
    let far = k
    const limit = Math.min(nodes.length - 1, k + 80)
    for (let m = limit; m > k; m--) {
      if (lineFits(map, cx, cy, nodes[m]![0], nodes[m]![1])) { far = m; break }
    }
    const p = nodes[far]!
    if (far === k && !lineFits(map, cx, cy, p[0], p[1])) {
      // should not happen; keep the raw node to stay safe
    }
    path.push(p)
    cx = p[0]
    cy = p[1]
    k = far + 1
  }
  const msg = adjusted ? `${FAILURE_TEXT[adjusted]} Walking to the nearest open spot.` : ''
  return { ok: true, path, goal, adjusted, failure: null, message: msg, expanded }
}

/** Unit input vector steering toward the next waypoint; drops reached waypoints. */
export function steer(x: number, y: number, path: [number, number][], arrive = 1.5): { dx: number; dy: number; done: boolean } {
  while (path.length) {
    const [px, py] = path[0]!
    const d = Math.hypot(px - x, py - y)
    if (d <= arrive) { path.shift(); continue }
    return { dx: (px - x) / d, dy: (py - y) / d, done: false }
  }
  return { dx: 0, dy: 0, done: true }
}
