import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  loadCampus, footFits, step, normalizeInput, findPath, walkPath, zoneAt, roomAt, seatNear, standSpot,
  WALK_SPEED, type CampusManifest, type Body,
} from '../src/index.ts'

const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../campus-map/generated/campus.map.json'), 'utf8')) as CampusManifest
const map = loadCampus(manifest)
const spawn: Body = { x: manifest.spawn.x, y: manifest.spawn.y, facing: 'up', moving: false }
const room = (id: string) => map.roomsById.get(id)!

describe('manifest', () => {
  it('has the eleven spaces with stable ids and capacities', () => {
    expect(manifest.rooms.map((r) => r.id)).toEqual([
      'leighton', 'bencho', 'hinton', 'focus-pod-1', 'focus-pod-2', 'focus-pod-3', 'focus-pod-4',
      'main-office', 'innovation-lab', 'neural-lab', 'makers-lab',
    ])
    expect(room('leighton').capacity).toBe(100)
    expect([room('leighton').name, room('bencho').name, room('leighton').sign]).toEqual(['LeCun', 'Bengio', 'LeCun'])
    expect(room('focus-pod-3').capacity).toBe(30)
    expect(room('main-office').capacity).toBeNull()
    expect(room('main-office').sourceSlug).toBe('zenith-office')
    expect(manifest.counts.specifiedSeats).toBe(420)
  })
  it('places merged seats at global = origin + local', () => {
    const s = map.seatsById.get('leighton:d001')!
    expect([s.x, s.y]).toEqual([204 + 115, 128 + 188])
  })
  it('spawns just inside the gate', () => {
    expect(footFits(map, spawn.x, spawn.y)).toBe(true)
    expect(zoneAt(map, spawn.x, spawn.y).id).toBe('gate')
    expect(spawn.y).toBeLessThan(manifest.gate.point.y)
  })
})

describe('movement', () => {
  it('normalizes diagonals', () => {
    const d = normalizeInput(1, 1)
    expect(Math.hypot(d.dx, d.dy)).toBeCloseTo(1)
    const a = step(map, spawn, { dx: 1, dy: -1 }, 0.25)
    const b = step(map, spawn, { dx: 0, dy: -1 }, 0.25)
    expect(Math.hypot(a.x - spawn.x, a.y - spawn.y)).toBeCloseTo(Math.hypot(b.x - spawn.x, b.y - spawn.y), 0)
  })
  it('is deterministic', () => {
    let a = spawn, b = spawn
    for (let i = 0; i < 200; i++) {
      const input = { dx: Math.sin(i), dy: Math.cos(i * 0.7) }
      a = step(map, a, input, 1 / 60)
      b = step(map, b, input, 1 / 60)
    }
    expect(a).toEqual(b)
  })
  it('walls block: walking north into Leighton\'s side wall never passes', () => {
    // stand in the north hall just below the building, left of the door
    let body: Body = { x: 600, y: 1420, facing: 'up', moving: false }
    expect(footFits(map, body.x, body.y)).toBe(true)
    for (let i = 0; i < 600; i++) body = step(map, body, { dx: 0, dy: -1 }, 1 / 60)
    expect(body.y).toBeGreaterThanOrEqual(room('leighton').bounds[1] + room('leighton').bounds[3])
    expect(roomAt(map, body.x, body.y)).toBeNull()
  })
  it('a huge dt cannot tunnel through a wall', () => {
    const body: Body = { x: 600, y: 1420, facing: 'up', moving: false }
    const after = step(map, body, { dx: 0, dy: -1 }, 5)
    expect(roomAt(map, after.x, after.y)).toBeNull()
  })
  it('slides along walls instead of sticking', () => {
    let body: Body = { x: 600, y: 1400, facing: 'up', moving: false }
    for (let i = 0; i < 60; i++) body = step(map, body, { dx: 1, dy: -1 }, 1 / 60)
    expect(body.x).toBeGreaterThan(640)
  })
})

describe('pathfinding', () => {
  it('walks from the gate into a pod through its door', () => {
    const pod = room('focus-pod-2')
    const r = findPath(map, spawn.x, spawn.y, pod.inside[0], pod.inside[1])
    expect(r.ok).toBe(true)
    const w = walkPath(map, spawn, r.path)
    expect(w.arrived).toBe(true)
    expect(w.maxStep).toBeLessThanOrEqual(WALK_SPEED / 60 + 1e-6)
    expect(roomAt(map, w.x, w.y)?.id).toBe('focus-pod-2')
  })
  it('snaps a click on furniture to the nearest open spot and says why', () => {
    const desk = map.seatsById.get('bencho:d010')!
    const r = findPath(map, spawn.x, spawn.y, desk.x, desk.y - 35) // the desk itself
    expect(r.ok).toBe(true)
    expect(r.adjusted).toBe('furniture')
    expect(r.message).toMatch(/furniture/i)
  })
  it('refuses targets outside the campus', () => {
    const r = findPath(map, spawn.x, spawn.y, 300, 4060)
    expect(r.ok).toBe(false)
    expect(r.failure).toBe('outside-campus')
  })
  it('treats a wall click as a wall', () => {
    const l = room('leighton')
    const r = findPath(map, spawn.x, spawn.y, l.bounds[0] + 2, l.bounds[1] + 300, { snapRadius: 0 })
    expect(r.ok).toBe(false)
    expect(r.failure).toBe('wall')
  })
  it('the fountain is an obstacle, the quad around it is walkable', () => {
    const r = findPath(map, spawn.x, spawn.y, 2048, 2050, { snapRadius: 0 })
    expect(r.failure).toBe('obstacle')
    expect(zoneAt(map, 2048, 2250).id).toBe('quad')
  })
  it('a forbidden (full or locked) room stops the route outside the threshold', () => {
    const pod = room('focus-pod-1')
    const r = findPath(map, spawn.x, spawn.y, pod.inside[0], pod.inside[1], { forbiddenRooms: new Set(['focus-pod-1']) })
    expect(r.ok).toBe(false)
    expect(r.failure).toBe('room-unavailable')
    const r2 = findPath(map, spawn.x, spawn.y, pod.outside[0], pod.outside[1], { forbiddenRooms: new Set(['focus-pod-1']) })
    expect(r2.ok).toBe(true)
    for (const [x, y] of r2.path) expect(roomAt(map, x, y)).toBeNull()
  })
  it('crosses the pond only by the bridge', () => {
    const r = findPath(map, 1266, 3420, 1266, 3740)
    expect(r.ok).toBe(true)
    const w = walkPath(map, { x: 1266, y: 3420, facing: 'down', moving: false }, r.path)
    expect(w.arrived).toBe(true)
    expect(footFits(map, 1100, 3560)).toBe(false) // water
  })
})

describe('seats', () => {
  it('finds a seat near the feet and a free spot to stand up into', () => {
    const s = map.seatsById.get('hinton:d050')!
    expect(seatNear(map, s.x + 10, s.y + 10)?.id).toBe(s.id)
    const spot = standSpot(map, s)!
    expect(spot).not.toBeNull()
    expect(footFits(map, spot[0], spot[1])).toBe(true)
  })
  it('stand-up avoids an occupied spot', () => {
    const s = map.seatsById.get('hinton:d050')!
    const first = standSpot(map, s)!
    const second = standSpot(map, s, (x, y) => x === first[0] && y === first[1])!
    expect(second).not.toEqual(first)
  })
  it('skips a taken seat', () => {
    const s = map.seatsById.get('leighton:d001')!
    expect(seatNear(map, s.x, s.y, 40, (id) => id === s.id)?.id).not.toBe(s.id)
  })
})
