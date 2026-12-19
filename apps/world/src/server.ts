import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer, type Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk'
import { loadCampus, type CampusManifest } from '@huddle/world-core'
import { randomUUID } from 'node:crypto'
import { Hello, Move, SeatClaim, CallStart, CallInvite, MusicSet, MusicMeta, StatusSet, Wave, ChatSend, ProfileRefresh, livekitRoomName, type ClientEvents, type ServerEvents, type PeerMove, type CallGrant, type CallState, type ChatMessage } from '@huddle/protocol'
import { verifyTicket, ticketSecretFromEnv } from '@huddle/protocol/ticket'
import { WorldState, type Identity } from './state.ts'
import { memoryMusicStore, mongoMusicStore, type MusicStore } from './music-store.ts'

export interface WorldConfig {
  production: boolean
  origin: string
  ticketSecret: string
  livekit: { apiUrl: string; publicUrl: string; key: string; secret: string } | null
  redisUrl: string | null
  mongoUri: string | null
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
    mongoUri: env.MONGODB_URI ?? null,
  }
}

export function loadManifest(): CampusManifest {
  const url = import.meta.resolve('@huddle/campus-map/campus.map.json')
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as CampusManifest
}

type S = Socket<ClientEvents, ServerEvents, Record<string, never>, { who: Identity; ready: boolean; moves: number[]; chats: number[]; metas?: number[] }>

const log = (msg: string, extra: Record<string, unknown> = {}) =>
  // ids and room names only: never positions history, tickets or tokens
  console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }))

export function startWorld(cfg: WorldConfig, opts: { port?: number; manifest?: CampusManifest; now?: () => number; music?: MusicStore } = {}) {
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
  let musicStore: MusicStore = opts.music ?? memoryMusicStore()
  const sockets = new Map<string, S>()
  const dirty = new Set<string>()

  // identity comes only from a signed ticket
  io.use((socket, next) => {
    const raw = (socket.handshake.auth as { ticket?: unknown }).ticket
    const claims = typeof raw === 'string' ? verifyTicket(raw, cfg.ticketSecret) : null
    if (!claims) return next(new Error('unauthorized'))
    if (cfg.production && claims.kind === 'dev') return next(new Error('unauthorized'))
    ;(socket as S).data = { who: { id: claims.sub, name: claims.name, avatar: claims.avatar, dev: claims.kind === 'dev', role: claims.role }, ready: false, moves: [], chats: [] }
    next()
  })

  // listeners get a grant that can only receive; they never appear as a tile
  const grant = async (id: string, name: string, room: string, listen = false): Promise<CallGrant> => {
    if (!cfg.livekit) throw new Error('media not configured')
    const livekitRoom = livekitRoomName(manifest.version, room)
    const at = new AccessToken(cfg.livekit.key, cfg.livekit.secret, { identity: id, name, ttl: '10m' })
    at.addGrant({ room: livekitRoom, roomJoin: true, canPublish: !listen, canSubscribe: true, canPublishData: false, hidden: listen })
    return { url: cfg.livekit.publicUrl, token: await at.toJwt(), room, livekitRoom, listen }
  }

  // leaving a call on the server also removes the person from the media room, so a stale client cannot stay in
  const dropFromMedia = (room: string, id: string) => {
    rooms?.removeParticipant(livekitRoomName(manifest.version, room), id).catch(() => { /* already gone */ })
  }
  const emitCall = (c: { room: string; state: CallState | null } | null) => {
    if (!c) return
    io.to('world').emit('call', { room: c.room, state: c.state })
    // the meeting ended: nobody is listening to it any more
    if (!c.state) for (const m of state.members.values()) if (m.listening === c.room) { m.listening = null; dropFromMedia(c.room, m.id) }
  }
  // socket.io rooms mirror where people are, for room chat and call chat
  const placeIn = (socket: S, room: string | null) => {
    for (const r of socket.rooms) if (r.startsWith('room:')) void socket.leave(r)
    if (room) void socket.join(`room:${room}`)
  }
  const callRoom = (socket: S, room: string | null) => {
    for (const r of socket.rooms) if (r.startsWith('call:')) void socket.leave(r)
    if (room) void socket.join(`call:${room}`)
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
      const { member, spawn } = state.join(who, p.data.spawnSeat, p.data.status)
      sockets.set(who.id, socket)
      socket.data.ready = true
      socket.join('world')
      placeIn(socket, member.room)
      callRoom(socket, null)
      ack({ ok: true, welcome: { you: member, peers: state.peers(who.id), seats: Object.fromEntries(state.seats), calls: [...state.calls.values()], music: Object.fromEntries(state.music), spawn, now: Date.now() } })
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
        placeIn(socket, me.room)
        const inCall = state.callOf(who.id)
        if (inCall && inCall !== r.roomChanged.to) {
          const c = state.leaveCall(who.id)
          emitCall(c)
          dropFromMedia(inCall, who.id)
          callRoom(socket, null)
          socket.emit('call:removed', { room: inCall, reason: 'left-room' })
        }
        const heard = state.listeningOf(who.id)
        if (heard && heard !== r.roomChanged.to) {
          state.stopListening(who.id)
          dropFromMedia(heard, who.id)
          socket.emit('call:removed', { room: heard, reason: 'stopped-listening' })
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

    type GrantAck = (r: { ok: true; grant: CallGrant } | { ok: false; reason: string }) => void
    const callAck = async (ack: GrantAck, start: CallStart | null) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      if (!cfg.livekit) return ack({ ok: false, reason: 'Calls are not set up on this server yet.' })
      const r = start ? state.startCall(who.id, start) : state.joinCall(who.id)
      if (!r.ok) return ack(r)
      try {
        ack({ ok: true, grant: await grant(who.id, who.name, r.call.room) })
        callRoom(socket, r.call.room)
        io.to('world').emit('call', { room: r.call.room, state: r.call })
        log(start ? 'call-start' : 'call-join', { user: who.id, room: r.call.room, people: r.call.participants.length })
      } catch {
        emitCall(state.leaveCall(who.id))
        ack({ ok: false, reason: 'Could not reach the call service. Try again.' })
      }
    }
    socket.on('call:start', (c, ack) => {
      const p = CallStart.safeParse(c)
      if (!p.success) { if (typeof ack === 'function') ack({ ok: false, reason: 'bad-request' }); return }
      void callAck(ack, p.data)
    })
    socket.on('call:join', (ack) => { void callAck(ack, null) })
    socket.on('call:listen', async (ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      if (!cfg.livekit) return ack({ ok: false, reason: 'no-media' })
      const r = state.listen(who.id)
      if (!r.ok) return ack(r)
      try { ack({ ok: true, grant: await grant(who.id, who.name, r.call.room, true) }) }
      catch { state.stopListening(who.id); ack({ ok: false, reason: 'no-media' }) }
    })
    socket.on('call:invite', (c, ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      const p = CallInvite.safeParse(c)
      if (!p.success) return ack({ ok: false, reason: 'bad-request' })
      const r = state.invite(who.id, p.data.ids)
      if (!r.ok) return ack(r)
      ack({ ok: true })
      if (r.call.visibility === 'private') io.to('world').emit('call', { room: r.call.room, state: r.call })
      const at = Date.now()
      for (const id of r.notify) sockets.get(id)?.emit('call:invited', { from: r.from, room: r.call.room, at })
      log('call-invite', { user: who.id, room: r.call.room, people: r.notify.length })
    })
    socket.on('call:leave', () => {
      const room = state.callOf(who.id)
      const c = state.leaveCall(who.id)
      emitCall(c)
      callRoom(socket, null)
      if (room) dropFromMedia(room, who.id)
    })

    socket.on('music:set', async (m, ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      const p = MusicSet.safeParse(m)
      if (!p.success) return ack({ ok: false, reason: 'bad-request' })
      const r = state.setMusic(who.id, p.data.room, p.data.urls)
      if (!r.ok) return ack(r)
      try { await musicStore.save(p.data.room, r.music) } catch { log('music-save-failed', { room: p.data.room }) }
      ack(r)
      io.to('world').emit('music', { room: p.data.room, music: r.music })
      log('music-set', { user: who.id, room: p.data.room, links: r.music?.items.length ?? 0 })
    })
    // listeners report playlist contents and track lengths; at most 20 reports in 10 seconds
    socket.on('music:meta', (m) => {
      if (!socket.data.ready) return
      const now = Date.now()
      socket.data.metas = (socket.data.metas ?? []).filter((t) => now - t < 10_000)
      if (socket.data.metas.length >= 20) return
      socket.data.metas.push(now)
      const p = MusicMeta.safeParse(m)
      if (!p.success) return
      const music = state.musicMeta(who.id, p.data)
      if (!music) return
      void musicStore.save(p.data.room, music).catch(() => log('music-save-failed', { room: p.data.room }))
      io.to('world').emit('music', { room: p.data.room, music })
    })

    socket.on('status:set', (b, ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      const p = StatusSet.safeParse(b)
      if (!p.success) return ack({ ok: false, reason: 'bad-request' })
      const you = state.setStatus(who.id, p.data.status)
      if (!you) return ack({ ok: false, reason: 'not-joined' })
      ack({ ok: true })
      socket.broadcast.to('world').emit('peer:profile', { id: you.id, name: you.name, avatar: you.avatar, role: you.role, status: you.status })
    })
    socket.on('wave', (b, ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      const p = Wave.safeParse(b)
      if (!p.success) return ack({ ok: false, reason: 'bad-request' })
      const r = state.wave(who.id, p.data.to)
      if (!r.ok) return ack(r)
      ack({ ok: true })
      sockets.get(p.data.to)?.emit('waved', { from: r.from, at: Date.now() })
    })

    // chat is delivered live and not stored yet; at most 5 messages in 5 seconds
    socket.on('chat:send', (m, ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      const now = Date.now()
      socket.data.chats = socket.data.chats.filter((t) => now - t < 5000)
      if (socket.data.chats.length >= 5) return ack({ ok: false, reason: 'You are sending messages too fast. Wait a moment.' })
      const p = ChatSend.safeParse(m)
      if (!p.success) return ack({ ok: false, reason: 'Messages are 1 to 500 characters.' })
      const me = state.members.get(who.id)
      if (!me) return ack({ ok: false, reason: 'not-joined' })
      const room = p.data.channel === 'room' ? me.room : p.data.channel === 'call' ? me.call : null
      if (p.data.channel !== 'everyone' && !room) return ack({ ok: false, reason: p.data.channel === 'call' ? 'Join the call to chat in it.' : 'Walk into a room to chat with the people in it.' })
      socket.data.chats.push(now)
      const message: ChatMessage = { id: randomUUID(), channel: p.data.channel, room, from: { id: me.id, name: me.name, avatar: me.avatar, role: me.role }, text: p.data.text, at: now }
      ack({ ok: true, message })
      const target = p.data.channel === 'everyone' ? 'world' : p.data.channel === 'room' ? `room:${room}` : `call:${room}`
      socket.to(target).emit('chat', message)
    })

    // a fresh ticket after a profile edit or role change; it must be for the same person
    socket.on('profile:refresh', (b, ack) => {
      if (typeof ack !== 'function' || !socket.data.ready) return
      const p = ProfileRefresh.safeParse(b)
      const claims = p.success ? verifyTicket(p.data.ticket, cfg.ticketSecret) : null
      if (!claims || claims.sub !== who.id || (cfg.production && claims.kind === 'dev')) return ack({ ok: false, reason: 'unauthorized' })
      who.name = claims.name
      who.avatar = claims.avatar
      who.role = claims.role
      const you = state.updateProfile(who.id, { name: claims.name, avatar: claims.avatar, role: claims.role })
      if (!you) return ack({ ok: false, reason: 'not-joined' })
      ack({ ok: true, you })
      socket.broadcast.to('world').emit('peer:profile', { id: you.id, name: you.name, avatar: you.avatar, role: you.role, status: you.status })
      const room = state.callOf(who.id)
      const call = room ? state.calls.get(room) : undefined
      if (call) io.to('world').emit('call', { room: call.room, state: call })
    })

    socket.on('disconnect', () => {
      // a replaced connection must not remove the newer one's presence
      if (sockets.get(who.id) !== socket) return
      sockets.delete(who.id)
      const room = state.callOf(who.id)
      const heard = state.listeningOf(who.id)
      if (heard) dropFromMedia(heard, who.id)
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
      if (!opts.music) {
        if (cfg.mongoUri) {
          try { musicStore = await mongoMusicStore(cfg.mongoUri, manifest.version.split('-')[0]!) }
          catch { if (cfg.production) throw new Error('MongoDB is required in production.'); log('music-store', { on: false, note: 'MongoDB unreachable; room music kept in memory' }) }
        } else if (cfg.production) throw new Error('MONGODB_URI must be set in production.')
      }
      for (const [room, m] of await musicStore.load()) state.music.set(room, m)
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
    async close() { clearInterval(fan); io.close(); await new Promise((r) => http.close(r)); await musicStore.close() },
  }
}
