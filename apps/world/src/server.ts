import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer, type Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk'
import { loadCampus, type CampusManifest } from '@huddle/world-core'
import { Hello, Move, SeatClaim, livekitRoomName, type ClientEvents, type ServerEvents, type PeerMove, type CallGrant, type CallState } from '@huddle/protocol'
import { verifyTicket, ticketSecretFromEnv } from '@huddle/protocol/ticket'
import { WorldState, type Identity } from './state.ts'

export interface WorldConfig {
  production: boolean
  origin: string
  ticketSecret: string
  livekit: { apiUrl: string; publicUrl: string; key: string; secret: string } | null
  redisUrl: string | null
}

/** Fail closed: production needs a real ticket secret and real media credentials, and refuses dev identities. */
export function configFromEnv(env: Record<string, string | undefined> = process.env): WorldConfig {
  const production = env.NODE_ENV === 'production'
  const key = env.LIVEKIT_API_KEY ?? (production ? undefined : 'devkey')
  const secret = env.LIVEKIT_API_SECRET ?? (production ? undefined : 'secret')
  const publicUrl = env.LIVEKIT_PUBLIC_URL ?? (production ? undefined : 'ws://127.0.0.1:7880')
  return {
    production,
    origin: env.WORLD_ALLOWED_ORIGIN ?? (production ? '' : 'http://localhost:3100'),
    ticketSecret: ticketSecretFromEnv(env),
    livekit: key && secret && publicUrl ? { apiUrl: env.LIVEKIT_API_URL ?? publicUrl.replace(/^ws/, 'http'), publicUrl, key, secret } : null,
    redisUrl: env.REDIS_URL ?? null,
  }
}

export function loadManifest(): CampusManifest {
  const url = import.meta.resolve('@huddle/campus-map/campus.map.json')
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as CampusManifest
}

type S = Socket<ClientEvents, ServerEvents, Record<string, never>, { who: Identity; ready: boolean; moves: number[] }>

const log = (msg: string, extra: Record<string, unknown> = {}) =>
  // ids and room names only: never positions history, tickets or tokens
  console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }))

export function startWorld(cfg: WorldConfig, opts: { port?: number; manifest?: CampusManifest; now?: () => number } = {}) {
  const manifest = opts.manifest ?? loadManifest()
  const state = new WorldState(loadCampus(manifest), opts.now)
  const http: HttpServer = createServer((req, res) => {
    if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, map: manifest.version, people: state.members.size })); return }
    res.writeHead(404); res.end()
  })
  const io = new Server<ClientEvents, ServerEvents>(http, {
    cors: { origin: cfg.origin, credentials: false },
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8_000,
  })
  const rooms = cfg.livekit ? new RoomServiceClient(cfg.livekit.apiUrl, cfg.livekit.key, cfg.livekit.secret) : null
  const sockets = new Map<string, S>()
  const dirty = new Set<string>()

  // identity comes only from a signed ticket
  io.use((socket, next) => {
    const raw = (socket.handshake.auth as { ticket?: unknown }).ticket
    const claims = typeof raw === 'string' ? verifyTicket(raw, cfg.ticketSecret) : null
    if (!claims) return next(new Error('unauthorized'))
    if (cfg.production && claims.kind === 'dev') return next(new Error('unauthorized'))
    ;(socket as S).data = { who: { id: claims.sub, name: claims.name, avatar: claims.avatar, dev: claims.kind === 'dev' }, ready: false, moves: [] }
    next()
  })

  const grant = async (id: string, name: string, room: string): Promise<CallGrant> => {
    if (!cfg.livekit) throw new Error('media not configured')
    const livekitRoom = livekitRoomName(manifest.version, room)
    const at = new AccessToken(cfg.livekit.key, cfg.livekit.secret, { identity: id, name, ttl: '10m' })
    at.addGrant({ room: livekitRoom, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false })
    return { url: cfg.livekit.publicUrl, token: await at.toJwt(), room, livekitRoom }
  }

  // leaving a call on the server also removes the person from the media room, so a stale client cannot stay in
  const dropFromMedia = (room: string, id: string) => {
    rooms?.removeParticipant(livekitRoomName(manifest.version, room), id).catch(() => { /* already gone */ })
  }
  const emitCall = (c: { room: string; state: CallState | null } | null) => {
    if (c) io.to('world').emit('call', { room: c.room, state: c.state })
  }

  io.on('connection', (raw) => {
    const socket = raw as S
    const who = socket.data.who

    socket.on('hello', (h, ack) => {
      if (typeof ack !== 'function') return
      const p = Hello.safeParse(h)
      if (!p.success) return ack({ ok: false, reason: 'bad-request' })
      if (p.data.map !== manifest.version) return ack({ ok: false, reason: 'map-version' })
      // one live connection per person: the newer tab wins
      const prev = sockets.get(who.id)
      if (prev && prev.id !== socket.id) {
        prev.emit('kicked', { reason: 'You opened the campus in another tab.' })
        prev.data.ready = false
        prev.disconnect(true)
      }
      const { member, spawn } = state.join(who, p.data.spawnSeat)
      sockets.set(who.id, socket)
      socket.data.ready = true
      socket.join('world')
      ack({ ok: true, welcome: { you: member, peers: state.peers(who.id), seats: Object.fromEntries(state.seats), calls: [...state.calls.values()], spawn } })
      socket.broadcast.to('world').emit('peer:join', member)
      if (spawn.seat) socket.broadcast.to('world').emit('seat', { seat: spawn.seat, by: who.id })
      log('join', { user: who.id, dev: who.dev, people: state.members.size })
    })

    socket.on('move', (mv) => {
      if (!socket.data.ready) return
      // at most 30 updates a second
      const now = Date.now()
      socket.data.moves = socket.data.moves.filter((t) => now - t < 1000)
      if (socket.data.moves.length >= 30) return
      socket.data.moves.push(now)
      const p = Move.safeParse(mv)
      if (!p.success) return
      const r = state.move(who.id, p.data)
      if (!r.ok) { socket.emit('correct', { ...r.correct, seq: p.data.seq }); return }
      dirty.add(who.id)
      if (r.seatReleased) io.to('world').emit('seat', { seat: r.seatReleased, by: null })
      if (r.roomChanged) {
        const me = state.peer(who.id)
        io.to('world').emit('peer:update', { id: me.id, seat: me.seat, room: me.room })
        const inCall = state.callOf(who.id)
        if (inCall && inCall !== r.roomChanged.to) {
          const c = state.leaveCall(who.id)
          emitCall(c)
          dropFromMedia(inCall, who.id)
          socket.emit('call:removed', { room: inCall, reason: 'left-room' })
        }
      }
    })

    socket.on('seat:claim', (s, ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      const p = SeatClaim.safeParse(s)
      if (!p.success) return ack({ ok: false, reason: 'bad-request' })
      const before = state.peer(who.id).seat
      const r = state.claimSeat(who.id, p.data.seat)
      if (!r.ok) return ack(r)
      ack({ ok: true })
      if (before && before !== p.data.seat) io.to('world').emit('seat', { seat: before, by: null })
      io.to('world').emit('seat', { seat: p.data.seat, by: who.id })
      dirty.add(who.id)
    })

    socket.on('seat:release', () => {
      if (!socket.data.ready) return
      const s = state.releaseSeat(who.id)
      if (s) io.to('world').emit('seat', { seat: s, by: null })
    })

    const callAck = (start: boolean) => async (ack: (r: { ok: true; grant: CallGrant } | { ok: false; reason: string }) => void) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      if (!cfg.livekit) return ack({ ok: false, reason: 'Calls are not set up on this server yet.' })
      const r = start ? state.startCall(who.id) : state.joinCall(who.id)
      if (!r.ok) return ack(r)
      try {
        ack({ ok: true, grant: await grant(who.id, who.name, r.call.room) })
        io.to('world').emit('call', { room: r.call.room, state: r.call })
        log(start ? 'call-start' : 'call-join', { user: who.id, room: r.call.room, people: r.call.participants.length })
      } catch {
        emitCall(state.leaveCall(who.id))
        ack({ ok: false, reason: 'Could not reach the call service. Try again.' })
      }
    }
    socket.on('call:start', callAck(true))
    socket.on('call:join', callAck(false))
    socket.on('call:leave', () => {
      const room = state.callOf(who.id)
      const c = state.leaveCall(who.id)
      emitCall(c)
      if (room) dropFromMedia(room, who.id)
    })

    socket.on('disconnect', () => {
      // a replaced connection must not remove the newer one's presence
      if (sockets.get(who.id) !== socket) return
      sockets.delete(who.id)
      const room = state.callOf(who.id)
      const { seat, call } = state.leave(who.id)
      dirty.delete(who.id)
      io.to('world').emit('peer:leave', { id: who.id })
      if (seat) io.to('world').emit('seat', { seat, by: null })
      emitCall(call)
      if (room) dropFromMedia(room, who.id)
      log('leave', { user: who.id, people: state.members.size })
    })
  })

  // movement fan-out at 10 Hz, only for people who moved
  const fan = setInterval(() => {
    if (!dirty.size) return
    const batch: PeerMove[] = []
    for (const id of dirty) {
      const p = state.members.get(id)
      if (p) batch.push({ id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, facing: p.facing, moving: p.moving })
    }
    dirty.clear()
    io.to('world').emit('moves', batch)
  }, 100)

  return {
    io, http, state,
    async listen(port = opts.port ?? 3101) {
      if (cfg.redisUrl) {
        try {
          const { createClient } = await import('redis')
          const { createAdapter } = await import('@socket.io/redis-adapter')
          const pub = createClient({ url: cfg.redisUrl })
          const sub = pub.duplicate()
          await Promise.all([pub.connect(), sub.connect()])
          io.adapter(createAdapter(pub, sub))
          log('redis-adapter', { on: true })
        } catch {
          if (cfg.production) throw new Error('Redis is required in production.')
          log('redis-adapter', { on: false, note: 'Redis unreachable; single process fan-out' })
        }
      }
      await new Promise<void>((r) => http.listen(port, '0.0.0.0', r))
      log('listening', { port, map: manifest.version, media: !!cfg.livekit })
      return (http.address() as { port: number }).port
    },
    async close() { clearInterval(fan); io.close(); await new Promise((r) => http.close(r)) },
  }
}
