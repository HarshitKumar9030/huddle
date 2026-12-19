'use client'
import { io, type Socket } from 'socket.io-client'
import { PROTOCOL_VERSION, type Ack, type CallGrant, type ClientEvents, type Move, type Peer, type PeerMove, type ServerEvents, type Welcome, type CallState, type Facing, type Music, type MusicMeta, type ChatMessage, type ChatChannel, type CallParticipant, type Status } from '@huddle/protocol'

const NO_ANSWER = { ok: false as const, reason: 'The campus did not answer. Try again.' }

export interface LinkHandlers {
  welcome(w: Welcome): void
  peerJoin(p: Peer): void
  peerLeave(id: string): void
  peerUpdate(p: Pick<Peer, 'id' | 'seat' | 'room'>): void
  peerProfile(p: Pick<Peer, 'id' | 'name' | 'avatar' | 'role' | 'status'>): void
  waved(from: CallParticipant, at: number): void
  invited(from: CallParticipant, room: string, at: number): void
  music(room: string, music: Music | null): void
  chat(m: ChatMessage): void
  moves(m: PeerMove[]): void
  seat(seat: string, by: string | null): void
  call(room: string, state: CallState | null): void
  callRemoved(room: string, reason: string): void
  correct(x: number, y: number, facing: Facing): void
  status(s: 'connecting' | 'online' | 'offline', reason?: string): void
}

/**
 * The browser's line to the world server. It sends intent (moves, seat claims, call requests)
 * and applies what the server decides. On reconnect it says hello again with a fresh ticket.
 */
export class WorldLink {
  private socket: Socket<ServerEvents, ClientEvents>
  private seq = 0
  private welcomed = false
  private kicked = false

  constructor(url: string, private getTicket: () => Promise<string>, private map: string, private spawnSeat: () => string | null, private h: LinkHandlers, private status: () => Status = () => 'free') {
    this.socket = io(url, {
      transports: ['websocket'],
      autoConnect: false,
      reconnectionDelay: 800,
      reconnectionDelayMax: 6000,
      // a fresh ticket on every (re)connect: tickets live two minutes
      auth: (cb) => { void this.getTicket().then((ticket) => cb({ ticket })).catch(() => cb({ ticket: '' })) },
    })
    const s = this.socket
    s.on('connect', () => {
      this.h.status('connecting')
      s.emit('hello', { protocol: PROTOCOL_VERSION, map: this.map, spawnSeat: this.welcomed ? null : this.spawnSeat(), status: this.status() }, (r) => {
        if (!r.ok) { this.h.status('offline', r.reason); s.disconnect(); return }
        this.welcomed = true
        this.h.welcome(r.welcome)
        this.h.status('online')
      })
    })
    s.on('disconnect', () => { if (!this.kicked) this.h.status('connecting') })
    s.on('connect_error', () => this.h.status('offline'))
    s.on('kicked', (k) => { this.kicked = true; this.h.status('offline', k.reason) })
    s.on('peer:join', (p) => this.h.peerJoin(p))
    s.on('peer:leave', (p) => this.h.peerLeave(p.id))
    s.on('peer:update', (p) => this.h.peerUpdate(p))
    s.on('peer:profile', (p) => this.h.peerProfile(p))
    s.on('music', (m) => this.h.music(m.room, m.music))
    s.on('waved', (w) => this.h.waved(w.from, w.at))
    s.on('call:invited', (c) => this.h.invited(c.from, c.room, c.at))
    s.on('chat', (m) => this.h.chat(m))
    s.on('moves', (m) => this.h.moves(m))
    s.on('seat', (x) => this.h.seat(x.seat, x.by))
    s.on('call', (c) => this.h.call(c.room, c.state))
    s.on('call:removed', (c) => this.h.callRemoved(c.room, c.reason))
    s.on('correct', (c) => this.h.correct(c.x, c.y, c.facing))
  }

  connect() { this.socket.connect() }
  close() { this.socket.close() }
  get connected() { return this.socket.connected && this.welcomed }

  move(m: Omit<Move, 'seq'>) { if (this.socket.connected) this.socket.emit('move', { ...m, seq: ++this.seq }) }

  claimSeat(seat: string): Promise<Ack> {
    if (!this.socket.connected) return Promise.resolve({ ok: true }) // offline: walk alone
    return this.socket.timeout(4000).emitWithAck('seat:claim', { seat }).catch(() => ({ ok: false as const, reason: 'The campus did not answer. Try again.' }))
  }
  releaseSeat() { if (this.socket.connected) this.socket.emit('seat:release') }

  startCall(opts: { visibility: 'public' | 'private'; invite: string[] }): Promise<Ack<{ grant: CallGrant }>> {
    return this.socket.timeout(6000).emitWithAck('call:start', opts).catch(() => NO_ANSWER)
  }
  listen(): Promise<Ack<{ grant: CallGrant }>> {
    return this.socket.timeout(6000).emitWithAck('call:listen').catch(() => NO_ANSWER)
  }
  invite(ids: string[]): Promise<Ack> {
    return this.socket.timeout(4000).emitWithAck('call:invite', { ids }).catch(() => NO_ANSWER)
  }
  setMusic(room: string, urls: string[] | null): Promise<Ack<{ music: Music | null }>> {
    return this.socket.timeout(6000).emitWithAck('music:set', { room, urls }).catch(() => NO_ANSWER)
  }
  /** tell the server what this player learned about the room's queue */
  musicMeta(m: MusicMeta) { if (this.socket.connected) this.socket.emit('music:meta', m) }
  setStatus(status: Status): Promise<Ack> {
    if (!this.socket.connected) return Promise.resolve({ ok: true })
    return this.socket.timeout(4000).emitWithAck('status:set', { status }).catch(() => NO_ANSWER)
  }
  wave(to: string): Promise<Ack> {
    if (!this.socket.connected) return Promise.resolve({ ok: false, reason: 'You are offline.' })
    return this.socket.timeout(4000).emitWithAck('wave', { to }).catch(() => NO_ANSWER)
  }
  sendChat(channel: ChatChannel, text: string): Promise<Ack<{ message: ChatMessage }>> {
    if (!this.socket.connected) return Promise.resolve({ ok: false, reason: 'You are offline. Reconnect to send messages.' })
    return this.socket.timeout(4000).emitWithAck('chat:send', { channel, text }).catch(() => NO_ANSWER)
  }
  refreshProfile(ticket: string): Promise<Ack<{ you: Peer }>> {
    if (!this.socket.connected) return Promise.resolve({ ok: true, you: null as unknown as Peer })
    return this.socket.timeout(4000).emitWithAck('profile:refresh', { ticket }).catch(() => NO_ANSWER)
  }
  joinCall(): Promise<Ack<{ grant: CallGrant }>> {
    return this.socket.timeout(6000).emitWithAck('call:join').catch(() => NO_ANSWER)
  }
  leaveCall() { if (this.socket.connected) this.socket.emit('call:leave') }
}
