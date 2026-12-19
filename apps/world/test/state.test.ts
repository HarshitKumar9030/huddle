import { describe, expect, it } from 'vitest'
import { loadCampus, type CampusManifest } from '@huddle/world-core'
import { WorldState } from '../src/state.ts'
import { loadManifest } from '../src/server.ts'

const map = loadCampus(loadManifest() as CampusManifest)
const who = (id: string, role: 'admin' | 'moderator' | 'member' = 'member') => ({ id, name: id, avatar: 1, dev: true, role })
const world = () => { let t = 1_000_000; const clock = { now: () => t, tick: (ms: number) => { t += ms } }; return { w: new WorldState(map, clock.now), clock } }

describe('spawn', () => {
  it('starts at the gate without a preference, at the seat with one', () => {
    const { w } = world()
    expect(w.join(who('a'), null).spawn).toMatchObject({ seat: null, fallback: null, x: map.manifest.spawn.x })
    const s = w.join(who('b'), 'leighton:d010').spawn
    expect(s).toMatchObject({ seat: 'leighton:d010', fallback: null })
    expect(w.seats.get('leighton:d010')).toBe('b')
    expect(w.peer('b').room).toBe('leighton')
  })
  it('falls back to the nearest free seat in the same room when taken', () => {
    const { w } = world()
    w.join(who('a'), 'leighton:d010')
    const s = w.join(who('b'), 'leighton:d010').spawn
    expect(s.fallback).toBe('taken')
    expect(s.seat).not.toBe('leighton:d010')
    const want = w.seat('leighton:d010')!, got = w.seat(s.seat!)!
    expect(got.room).toBe('leighton')
    // no free seat in the room is closer than the one chosen
    const closer = map.manifest.seats.filter((x) => x.room === 'leighton' && !w.seats.has(x.id) && Math.hypot(x.x - want.x, x.y - want.y) < Math.hypot(got.x - want.x, got.y - want.y))
    expect(closer).toHaveLength(0)
  })
  it('an unknown seat id spawns at the gate', () => {
    const { w } = world()
    expect(w.join(who('a'), 'nope:d1').spawn).toMatchObject({ seat: null, fallback: 'unknown' })
  })
  it('a reconnect within a minute resumes where you were; later, the gate', () => {
    const { w, clock } = world()
    w.join(who('a'), null)
    const g = map.manifest.spawn
    clock.tick(100)
    w.move('a', { seq: 1, x: g.x, y: g.y - 20, facing: 'up', moving: false })
    w.leave('a')
    clock.tick(5_000)
    expect(w.join(who('a'), null).spawn).toMatchObject({ y: g.y - 20, seat: null })
    w.leave('a')
    clock.tick(61_000)
    expect(w.join(who('a'), null).spawn).toMatchObject({ y: g.y })
  })
  it('leaving frees the seat for the next person', () => {
    const { w } = world()
    w.join(who('a'), 'leighton:d010')
    w.leave('a')
    expect(w.join(who('b'), 'leighton:d010').spawn.fallback).toBeNull()
  })
})

describe('movement', () => {
  it('accepts walking speed and rejects teleports and walls', () => {
    const { w, clock } = world()
    w.join(who('a'), null)
    const g = map.manifest.spawn
    clock.tick(100)
    expect(w.move('a', { seq: 1, x: g.x, y: g.y - 20, facing: 'up', moving: true }).ok).toBe(true)
    clock.tick(100)
    const tele = w.move('a', { seq: 2, x: g.x, y: g.y - 900, facing: 'up', moving: true })
    expect(tele.ok).toBe(false)
    if (!tele.ok) expect(tele.correct.y).toBeCloseTo(g.y - 20)
    // stale sequence numbers are ignored
    expect(w.move('a', { seq: 1, x: 1, y: 1, facing: 'up', moving: true }).ok).toBe(true)
    expect(w.peer('a').y).toBeCloseTo(g.y - 20)
  })
  it('walking away from a seat releases it', () => {
    const { w, clock } = world()
    w.join(who('a'), 'leighton:d010')
    const s = w.seat('leighton:d010')!
    clock.tick(200)
    const r = w.move('a', { seq: 1, x: s.x, y: s.y + 20, facing: 'down', moving: true })
    expect(r.ok && r.seatReleased).toBe('leighton:d010')
    expect(w.seats.has('leighton:d010')).toBe(false)
  })
})

describe('seats', () => {
  it('one person per seat, and only within reach', () => {
    const { w } = world()
    w.join(who('a'), 'leighton:d010')
    w.join(who('b'), null)
    expect(w.claimSeat('b', 'leighton:d010')).toMatchObject({ ok: false, reason: /already sitting/ })
    expect(w.claimSeat('b', 'leighton:d011')).toMatchObject({ ok: false, reason: /closer/ })
  })
})

describe('calls', () => {
  it('start, join, leave; the call ends with its last person', () => {
    const { w } = world()
    w.join(who('a'), 'leighton:d010')
    w.join(who('b'), 'leighton:d011')
    w.join(who('c'), null) // at the gate, not in a room
    const s = w.startCall('a')
    expect(s.ok && s.call.participants.map((p) => p.id)).toEqual(['a'])
    expect(w.startCall('b').ok).toBe(true) // starting where a call runs joins it
    expect(w.calls.get('leighton')!.participants).toHaveLength(2)
    expect(w.joinCall('c')).toMatchObject({ ok: false, reason: /inside rooms/ })
    expect(w.leaveCall('a')).toMatchObject({ room: 'leighton', state: { participants: [{ id: 'b' }] } })
    expect(w.leaveCall('b')).toEqual({ room: 'leighton', state: null })
    expect(w.calls.size).toBe(0)
  })
  it('joining needs a running call in your own room', () => {
    const { w } = world()
    w.join(who('a'), 'leighton:d010')
    w.join(who('b'), 'hinton:d001')
    w.startCall('a')
    expect(w.joinCall('b')).toMatchObject({ ok: false, reason: /no call in this room/ })
  })
})

describe('private meetings, listening and music', () => {
  const seatIn = (w: WorldState, id: string, seat: string, role: 'admin' | 'moderator' | 'member' = 'member') => w.join(who(id, role), seat)

  it('only admins and moderators start private meetings; only invited people hear or join them', () => {
    const { w } = world()
    seatIn(w, 'student', 'leighton:d010')
    seatIn(w, 'founder', 'leighton:d011', 'admin')
    seatIn(w, 'staff', 'leighton:d012', 'moderator')
    expect(w.startCall('student', { visibility: 'private', invite: [] })).toMatchObject({ ok: false })
    const r = w.startCall('founder', { visibility: 'private', invite: ['staff'] })
    expect(r.ok).toBe(true)
    expect(w.listen('student')).toEqual({ ok: false, reason: 'private' })
    expect(w.joinCall('student').ok).toBe(false)
    expect(w.listen('staff').ok).toBe(true)
    expect(w.invite('founder', ['student']).ok).toBe(true)
    expect(w.listen('student').ok).toBe(true)
  })

  it('anyone in the room hears a public meeting; nobody outside it does', () => {
    const { w } = world()
    seatIn(w, 'a', 'leighton:d010')
    seatIn(w, 'b', 'leighton:d011')
    w.join(who('c'), null) // at the gate, outside every room
    w.startCall('a')
    expect(w.listen('b').ok).toBe(true)
    expect(w.listeningOf('b')).toBe('leighton')
    expect(w.listen('c')).toEqual({ ok: false, reason: 'not-in-room' })
    // joining replaces listening
    w.joinCall('b')
    expect(w.listeningOf('b')).toBeNull()
  })

  it('only admins set room music, and only from YouTube or Spotify links', () => {
    const { w } = world()
    seatIn(w, 'mod', 'leighton:d010', 'moderator')
    seatIn(w, 'admin', 'leighton:d011', 'admin')
    expect(w.setMusic('mod', 'leighton', 'https://youtu.be/dQw4w9WgXcQ')).toEqual({ ok: false, reason: 'Only admins can choose room music.' })
    expect(w.setMusic('admin', 'leighton', 'https://evil.example/x').ok).toBe(false)
    expect(w.setMusic('admin', 'nowhere', 'https://youtu.be/dQw4w9WgXcQ').ok).toBe(false)
    const r = w.setMusic('admin', 'leighton', 'https://youtu.be/dQw4w9WgXcQ')
    expect(r).toMatchObject({ ok: true, music: { provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ', setBy: 'admin' } })
    expect(w.setMusic('admin', 'leighton', null)).toEqual({ ok: true, music: null })
    expect(w.music.size).toBe(0)
  })

  it('a profile update renames the person everywhere, including on a call', () => {
    const { w } = world()
    seatIn(w, 'a', 'leighton:d010')
    w.startCall('a')
    w.updateProfile('a', { name: 'Ada', avatar: 7, role: 'member' })
    expect(w.peer('a')).toMatchObject({ name: 'Ada', avatar: 7 })
    expect(w.calls.get('leighton')!.participants[0]).toMatchObject({ name: 'Ada', avatar: 7 })
  })
})
