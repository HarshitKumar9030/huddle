import { z } from 'zod'

/**
 * Wire format between the browser and the world server.
 * The server parses every client message with these schemas and decides identity, position,
 * room, seat and call membership itself; nothing here is trusted because a client sent it.
 */

export const PROTOCOL_VERSION = 1

export const Facing = z.enum(['up', 'down', 'left', 'right'])
export type Facing = z.infer<typeof Facing>

const id = z.string().min(1).max(80)

/** workspace roles; decided by the web server and carried in the signed ticket, never by a client message */
export const Role = z.enum(['admin', 'moderator', 'member'])
export type Role = z.infer<typeof Role>
/** who may start a private meeting */
export const canStartPrivate = (r: Role) => r === 'admin' || r === 'moderator'
/** who may set a room's music */
export const canSetMusic = (r: Role) => r === 'admin'

export const DISPLAY_NAME = z.string().trim().min(2).max(32).regex(/^[^<>\u0000-\u001f]+$/, 'Use letters, numbers and simple punctuation.')
const coord = z.number().finite().min(0).max(100_000)

// ---------- client → server ----------
export const Hello = z.object({
  protocol: z.literal(PROTOCOL_VERSION),
  map: z.string().min(1).max(80),
  /** the seat this person likes to start at; the server checks it exists and is free */
  spawnSeat: id.nullable(),
})
export type Hello = z.infer<typeof Hello>

export const Move = z.object({
  seq: z.number().int().nonnegative(),
  x: coord,
  y: coord,
  facing: Facing,
  moving: z.boolean(),
})
export type Move = z.infer<typeof Move>

export const SeatClaim = z.object({ seat: id })
export type SeatClaim = z.infer<typeof SeatClaim>

export const CallStart = z.object({
  visibility: z.enum(['public', 'private']),
  /** people allowed to hear and join a private meeting (besides whoever starts it) */
  invite: z.array(id).max(200).default([]),
})
export type CallStart = z.infer<typeof CallStart>

export const CallInvite = z.object({ ids: z.array(id).min(1).max(200) })

/** a YouTube or Spotify link; the server parses it and keeps only the provider, kind and id */
export const MusicSet = z.object({ room: id, url: z.string().trim().max(400).nullable() })
export type MusicSet = z.infer<typeof MusicSet>

export const ChatChannel = z.enum(['room', 'call', 'everyone'])
export type ChatChannel = z.infer<typeof ChatChannel>
export const ChatSend = z.object({ channel: ChatChannel, text: z.string().trim().min(1).max(500) })
export type ChatSend = z.infer<typeof ChatSend>

export const ProfileRefresh = z.object({ ticket: z.string().min(10).max(4000) })

// ---------- server → client ----------
export interface Peer {
  id: string
  name: string
  avatar: number
  /** development identities are labelled in the UI */
  dev: boolean
  role: Role
  x: number
  y: number
  facing: Facing
  moving: boolean
  seat: string | null
  room: string | null
}

export interface CallParticipant { id: string; name: string; avatar: number }
export interface CallState {
  room: string
  startedBy: string
  startedAt: number
  participants: CallParticipant[]
  /** public meetings are heard by anyone in the room; private ones only by people invited */
  visibility: 'public' | 'private'
  invited: string[]
}

/** room music: only the provider, kind and id are kept, never a raw URL */
export interface Music {
  provider: 'youtube' | 'spotify'
  kind: 'video' | 'playlist' | 'track' | 'album' | 'episode' | 'show'
  id: string
  setBy: string
  setAt: number
}

export interface ChatMessage {
  id: string
  channel: ChatChannel
  /** the room for room and call messages */
  room: string | null
  from: { id: string; name: string; avatar: number; role: Role }
  text: string
  at: number
}

export interface Spawn {
  x: number
  y: number
  facing: Facing
  seat: string | null
  /** why the person did not get the seat they asked for */
  fallback: 'taken' | 'unknown' | 'no-seat' | null
}

export interface Welcome {
  you: Peer
  peers: Peer[]
  seats: Record<string, string>
  calls: CallState[]
  music: Record<string, Music>
  spawn: Spawn
}

export interface PeerMove { id: string; x: number; y: number; facing: Facing; moving: boolean }

/** a short-lived grant to one room's call; the URL is the media server's public address */
export interface CallGrant { url: string; token: string; room: string; livekitRoom: string; listen: boolean }

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; reason: string }

export interface ServerEvents {
  'peer:join': (p: Peer) => void
  'peer:leave': (p: { id: string }) => void
  'peer:update': (p: Pick<Peer, 'id' | 'seat' | 'room'>) => void
  'peer:profile': (p: Pick<Peer, 'id' | 'name' | 'avatar' | 'role'>) => void
  moves: (m: PeerMove[]) => void
  seat: (s: { seat: string; by: string | null }) => void
  call: (c: { room: string; state: CallState | null }) => void
  'call:removed': (c: { room: string; reason: string }) => void
  music: (m: { room: string; music: Music | null }) => void
  chat: (m: ChatMessage) => void
  correct: (c: { x: number; y: number; facing: Facing; seq: number }) => void
  kicked: (k: { reason: string }) => void
}

export interface ClientEvents {
  hello: (h: Hello, ack: (r: Ack<{ welcome: Welcome }>) => void) => void
  move: (m: Move) => void
  'seat:claim': (s: SeatClaim, ack: (r: Ack) => void) => void
  'seat:release': () => void
  'call:start': (c: CallStart, ack: (r: Ack<{ grant: CallGrant }>) => void) => void
  'call:join': (ack: (r: Ack<{ grant: CallGrant }>) => void) => void
  /** hear the meeting in the room you are in without joining it (public, or private and invited) */
  'call:listen': (ack: (r: Ack<{ grant: CallGrant }>) => void) => void
  'call:invite': (c: { ids: string[] }, ack: (r: Ack) => void) => void
  'call:leave': () => void
  'music:set': (m: MusicSet, ack: (r: Ack<{ music: Music | null }>) => void) => void
  'chat:send': (m: ChatSend, ack: (r: Ack<{ message: ChatMessage }>) => void) => void
  /** a fresh ticket after the person edited their profile or their role changed */
  'profile:refresh': (p: { ticket: string }, ack: (r: Ack<{ you: Peer }>) => void) => void
}

/** LiveKit room name for one campus room's call */
export const livekitRoomName = (map: string, room: string) => `${map.split('-')[0]}:${room}`

/**
 * Parse a YouTube or Spotify link into provider, kind and id. Anything else is refused,
 * so the browser only ever builds embed URLs from known hosts and safe ids.
 */
export function parseMusicUrl(raw: string): Pick<Music, 'provider' | 'kind' | 'id'> | null {
  let u: URL
  try { u = new URL(raw) } catch { return null }
  if (u.protocol !== 'https:') return null
  const host = u.hostname.replace(/^(www|m|music)\./, '')
  const ok = (v: string | null | undefined, re: RegExp) => (v && re.test(v) ? v : null)
  const YT = /^[A-Za-z0-9_-]{11}$/
  const YTL = /^[A-Za-z0-9_-]{12,64}$/
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const list = ok(u.searchParams.get('list'), YTL)
    const v = ok(u.searchParams.get('v'), YT)
    if (u.pathname === '/playlist' && list) return { provider: 'youtube', kind: 'playlist', id: list }
    if (u.pathname === '/watch' && v) return { provider: 'youtube', kind: 'video', id: v }
    const m = u.pathname.match(/^\/(embed|shorts|live)\/([A-Za-z0-9_-]{11})$/)
    if (m) return { provider: 'youtube', kind: 'video', id: m[2]! }
    return null
  }
  if (host === 'youtu.be') {
    const v = ok(u.pathname.slice(1), YT)
    return v ? { provider: 'youtube', kind: 'video', id: v } : null
  }
  if (host === 'open.spotify.com') {
    const m = u.pathname.replace(/^\/intl-[a-z]{2}(-[A-Za-z]{2})?/, '').match(/^\/(embed\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]{22})$/)
    return m ? { provider: 'spotify', kind: m[2] as Music['kind'], id: m[3]! } : null
  }
  return null
}

/** the only embed URLs the browser builds for room music */
export function musicEmbedUrl(m: Pick<Music, 'provider' | 'kind' | 'id'>): string {
  if (m.provider === 'youtube') {
    const base = 'https://www.youtube-nocookie.com/embed/'
    const q = 'autoplay=1&controls=0&disablekb=1&modestbranding=1&rel=0&playsinline=1&enablejsapi=1'
    return m.kind === 'playlist' ? `${base}videoseries?list=${m.id}&loop=1&${q}` : `${base}${m.id}?loop=1&playlist=${m.id}&${q}`
  }
  return `https://open.spotify.com/embed/${m.kind}/${m.id}?theme=0`
}
