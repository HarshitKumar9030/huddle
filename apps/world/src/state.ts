import { footFits, findPath, roomAt, WALK_SPEED, type CampusMap, type SeatDef } from '@huddle/world-core'
import { canStartPrivate, canSetMusic, parseMusicUrl, type Ack, type CallState, type Facing, type Move, type Music, type Peer, type Role, type Spawn } from '@huddle/protocol'

/**
 * The authoritative world. Pure state and rules, no sockets: the server layer calls in and
 * broadcasts what changed. Everything a client could lie about (position, room, seat, call
 * membership, capacity) is decided here.
 */

export interface Identity { id: string; name: string; avatar: number; dev: boolean; role: Role }

interface Member extends Peer {
  lastAt: number
  seq: number
  call: string | null
  /** the room whose meeting this person is listening to without joining */
  listening: string | null
}

/** how far a seated person may be from a seat when claiming it (matches the client's reach) */
const SEAT_REACH = 28
/** movement allowance: 1.5x walking speed plus slack for jitter and batching */
const SPEED_SLACK = 1.5
const DIST_SLACK = 12
const RESUME_MS = 60_000

export type MoveResult =
  | { ok: true; roomChanged: { from: string | null; to: string | null } | null; seatReleased: string | null }
  | { ok: false; correct: { x: number; y: number; facing: Facing } }

export class WorldState {
  readonly members = new Map<string, Member>()
  /** seat id → member id */
  readonly seats = new Map<string, string>()
  /** room id → call */
  readonly calls = new Map<string, CallState>()
  /** room id → music (loaded from and saved to the store by the server layer) */
  readonly music = new Map<string, Music>()
  private seatById = new Map<string, SeatDef>()
  /** where people were when they dropped, so a reconnect within a minute resumes there (memory only) */
  private recent = new Map<string, { x: number; y: number; facing: Facing; at: number }>()

  constructor(readonly map: CampusMap, private now: () => number = Date.now) {
    for (const s of map.manifest.seats) this.seatById.set(s.id, s)
  }

  seat(id: string) { return this.seatById.get(id) }

  // ---------- presence ----------
  join(who: Identity, spawnSeat: string | null): { member: Peer; spawn: Spawn } {
    if (this.members.has(who.id)) this.leave(who.id)
    const was = this.recent.get(who.id)
    this.recent.delete(who.id)
    const resume = !spawnSeat && was && this.now() - was.at < RESUME_MS && footFits(this.map, was.x, was.y)
    const spawn: Spawn = resume ? { x: was.x, y: was.y, facing: was.facing, seat: null, fallback: null } : this.spawnFor(spawnSeat)
    const m: Member = {
      ...who, x: spawn.x, y: spawn.y, facing: spawn.facing, moving: false,
      seat: spawn.seat, room: roomAt(this.map, spawn.x, spawn.y)?.id ?? null,
      lastAt: this.now(), seq: 0, call: null, listening: null,
    }
    this.members.set(who.id, m)
    if (spawn.seat) this.seats.set(spawn.seat, who.id)
    return { member: this.peer(m), spawn }
  }

  /**
   * Start at your chosen seat; if someone is in it, at the nearest free seat (same room first);
   * with no seat chosen, or none free, at the campus gate.
   */
  spawnFor(pref: string | null): Spawn {
    const gate = this.map.manifest.spawn
    const atGate = (fallback: Spawn['fallback']): Spawn => ({ x: gate.x, y: gate.y, facing: gate.facing, seat: null, fallback })
    if (!pref) return atGate(null)
    const want = this.seatById.get(pref)
    if (!want) return atGate('unknown')
    const free = (s: SeatDef) => !this.seats.has(s.id)
    if (free(want)) return { x: want.x, y: want.y, facing: want.facing, seat: want.id, fallback: null }
    const d = (s: SeatDef) => Math.hypot(s.x - want.x, s.y - want.y)
    const all = [...this.seatById.values()].filter(free)
    const sameRoom = all.filter((s) => s.room === want.room)
    const pick = (sameRoom.length ? sameRoom : all).sort((a, b) => d(a) - d(b))[0]
    if (!pick) return atGate('no-seat')
    return { x: pick.x, y: pick.y, facing: pick.facing, seat: pick.id, fallback: 'taken' }
  }

  leave(id: string): { seat: string | null; call: { room: string; state: CallState | null } | null } {
    const m = this.members.get(id)
    if (!m) return { seat: null, call: null }
    const seat = this.releaseSeat(id)
    const call = this.leaveCall(id)
    m.listening = null
    this.members.delete(id)
    this.recent.set(id, { x: m.x, y: m.y, facing: m.facing, at: this.now() })
    for (const [k, v] of this.recent) if (this.now() - v.at > RESUME_MS) this.recent.delete(k)
    return { seat, call }
  }

  peer(m: Member | string): Peer {
    const x = typeof m === 'string' ? this.members.get(m)! : m
    return { id: x.id, name: x.name, avatar: x.avatar, dev: x.dev, role: x.role, x: x.x, y: x.y, facing: x.facing, moving: x.moving, seat: x.seat, room: x.room }
  }
  peers(except?: string): Peer[] { return [...this.members.values()].filter((m) => m.id !== except).map((m) => this.peer(m)) }

  // ---------- movement ----------
  move(id: string, mv: Move): MoveResult {
    const m = this.members.get(id)
    if (!m) return { ok: false, correct: { x: 0, y: 0, facing: 'down' } }
    if (mv.seq <= m.seq) return { ok: true, roomChanged: null, seatReleased: null } // stale or duplicate
    const now = this.now()
    const dt = Math.min(1, Math.max(1 / 60, (now - m.lastAt) / 1000))
    const d = Math.hypot(mv.x - m.x, mv.y - m.y)
    const correct = { ok: false as const, correct: { x: m.x, y: m.y, facing: m.facing } }
    if (d > 0.5) {
      const budget = WALK_SPEED * dt * SPEED_SLACK + DIST_SLACK
      if (d > budget) return correct
      if (!footFits(this.map, mv.x, mv.y)) return correct
      if (!this.clearLine(m.x, m.y, mv.x, mv.y)) {
        // the straight line clips a corner the walker slid around: accept only a short real path
        const p = findPath(this.map, m.x, m.y, mv.x, mv.y)
        if (!p.ok || p.adjusted) return correct
        let len = 0, px = m.x, py = m.y
        for (const [qx, qy] of p.path) { len += Math.hypot(qx - px, qy - py); px = qx; py = qy }
        if (len > budget * 1.2) return correct
      }
    }
    let seatReleased: string | null = null
    if (m.seat && d > 1) seatReleased = this.releaseSeat(id)
    m.x = mv.x; m.y = mv.y; m.facing = mv.facing; m.moving = mv.moving; m.seq = mv.seq; m.lastAt = now
    const room = roomAt(this.map, m.x, m.y)?.id ?? null
    let roomChanged = null
    if (room !== m.room) { roomChanged = { from: m.room, to: room }; m.room = room }
    return { ok: true, roomChanged, seatReleased }
  }

  private clearLine(x0: number, y0: number, x1: number, y1: number) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4)
    for (let i = 1; i < n; i++) if (!footFits(this.map, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return false
    return true
  }

  // ---------- seats ----------
  claimSeat(id: string, seatId: string): Ack<{ x: number; y: number; facing: Facing }> {
    const m = this.members.get(id)
    const s = this.seatById.get(seatId)
    if (!m || !s) return { ok: false, reason: 'That seat does not exist.' }
    const holder = this.seats.get(seatId)
    if (holder && holder !== id) return { ok: false, reason: 'Someone is already sitting there.' }
    if (Math.hypot(s.x - m.x, s.y - m.y) > SEAT_REACH) return { ok: false, reason: 'Walk closer to that seat first.' }
    if (m.seat && m.seat !== seatId) this.releaseSeat(id)
    this.seats.set(seatId, id)
    m.seat = seatId
    m.x = s.x; m.y = s.y; m.facing = s.facing; m.moving = false
    m.room = roomAt(this.map, m.x, m.y)?.id ?? m.room
    return { ok: true, x: s.x, y: s.y, facing: s.facing }
  }

  releaseSeat(id: string): string | null {
    const m = this.members.get(id)
    if (!m?.seat) return null
    const s = m.seat
    if (this.seats.get(s) === id) this.seats.delete(s)
    m.seat = null
    return s
  }

  // ---------- calls ----------
  /** start a call in the room you are standing in, or join it if one is already running */
  startCall(id: string, opts: { visibility: 'public' | 'private'; invite: string[] } = { visibility: 'public', invite: [] }): Ack<{ call: CallState }> {
    const m = this.members.get(id)
    if (!m) return { ok: false, reason: 'You are not on campus.' }
    if (!m.room) return { ok: false, reason: 'Calls happen inside rooms. Walk into one first.' }
    const existing = this.calls.get(m.room)
    if (existing) return this.joinCall(id)
    if (opts.visibility === 'private' && !canStartPrivate(m.role)) return { ok: false, reason: 'Only admins and moderators can start a private meeting.' }
    const invited = opts.visibility === 'private' ? [...new Set([id, ...opts.invite])].slice(0, 200) : []
    const call: CallState = { room: m.room, startedBy: id, startedAt: this.now(), participants: [], visibility: opts.visibility, invited }
    this.calls.set(m.room, call)
    return this.joinCall(id)
  }

  joinCall(id: string): Ack<{ call: CallState }> {
    const m = this.members.get(id)
    if (!m) return { ok: false, reason: 'You are not on campus.' }
    if (!m.room) return { ok: false, reason: 'Calls happen inside rooms. Walk into one first.' }
    const call = this.calls.get(m.room)
    if (!call) return { ok: false, reason: 'There is no call in this room right now.' }
    if (!this.mayHear(m, call)) return { ok: false, reason: 'This is a private meeting. Ask someone in it to invite you.' }
    if (m.call && m.call !== m.room) this.leaveCall(id)
    if (!call.participants.some((p) => p.id === id)) {
      const cap = this.map.roomsById.get(m.room)?.capacity
      if (cap != null && call.participants.length >= cap) return { ok: false, reason: `This call is full (${cap} people).` }
      call.participants.push({ id, name: m.name, avatar: m.avatar })
    }
    m.call = m.room
    m.listening = null
    return { ok: true, call }
  }

  /** returns the room's new call state (null when the call ended) */
  leaveCall(id: string): { room: string; state: CallState | null } | null {
    const m = this.members.get(id)
    if (!m?.call) return null
    const room = m.call
    m.call = null
    const call = this.calls.get(room)
    if (!call) return null
    call.participants = call.participants.filter((p) => p.id !== id)
    if (!call.participants.length) { this.calls.delete(room); return { room, state: null } }
    return { room, state: call }
  }

  callOf(id: string) { return this.members.get(id)?.call ?? null }

  /** admins hear everything they are invited to like anyone else: private means invited, not senior */
  private mayHear(m: Member, call: CallState) {
    return call.visibility === 'public' || call.invited.includes(m.id)
  }

  /** hear the meeting in your room without joining: public meetings, or private ones you are invited to */
  listen(id: string): Ack<{ call: CallState }> {
    const m = this.members.get(id)
    if (!m) return { ok: false, reason: 'not-joined' }
    if (!m.room) return { ok: false, reason: 'not-in-room' }
    const call = this.calls.get(m.room)
    if (!call) return { ok: false, reason: 'no-call' }
    if (!this.mayHear(m, call)) return { ok: false, reason: 'private' }
    m.listening = m.room
    return { ok: true, call }
  }
  listeningOf(id: string) { return this.members.get(id)?.listening ?? null }
  stopListening(id: string): string | null {
    const m = this.members.get(id)
    const r = m?.listening ?? null
    if (m) m.listening = null
    return r
  }

  /** people on a private meeting can invite others; returns the new state */
  invite(id: string, ids: string[]): Ack<{ call: CallState }> {
    const m = this.members.get(id)
    const room = m?.call
    const call = room ? this.calls.get(room) : undefined
    if (!m || !call) return { ok: false, reason: 'Join the meeting first.' }
    if (call.visibility !== 'private') return { ok: false, reason: 'Anyone in the room can already hear this meeting.' }
    call.invited = [...new Set([...call.invited, ...ids])].slice(0, 200)
    return { ok: true, call }
  }

  /** a new ticket: name, avatar and role change, everything else stays */
  updateProfile(id: string, p: { name: string; avatar: number; role: Role }): Peer | null {
    const m = this.members.get(id)
    if (!m) return null
    m.name = p.name
    m.avatar = p.avatar
    m.role = p.role
    for (const call of this.calls.values()) for (const x of call.participants) if (x.id === id) { x.name = p.name; x.avatar = p.avatar }
    return this.peer(m)
  }

  /** room music: admins only, a known room, a YouTube or Spotify link (or null to stop) */
  setMusic(id: string, room: string, url: string | null): Ack<{ music: Music | null }> {
    const m = this.members.get(id)
    if (!m) return { ok: false, reason: 'not-joined' }
    if (!canSetMusic(m.role)) return { ok: false, reason: 'Only admins can choose room music.' }
    if (!this.map.roomsById.has(room)) return { ok: false, reason: 'Unknown room.' }
    if (url === null || url === '') { this.music.delete(room); return { ok: true, music: null } }
    const parsed = parseMusicUrl(url)
    if (!parsed) return { ok: false, reason: 'Paste a YouTube or Spotify link (a video, playlist, track, album or episode).' }
    const music: Music = { ...parsed, setBy: id, setAt: this.now() }
    this.music.set(room, music)
    return { ok: true, music }
  }
}
