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

// ---------- server → client ----------
export interface Peer {
  id: string
  name: string
  avatar: number
  /** development identities are labelled in the UI */
  dev: boolean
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
  spawn: Spawn
}

export interface PeerMove { id: string; x: number; y: number; facing: Facing; moving: boolean }

/** a short-lived grant to one room's call; the URL is the media server's public address */
export interface CallGrant { url: string; token: string; room: string; livekitRoom: string }

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; reason: string }

export interface ServerEvents {
  'peer:join': (p: Peer) => void
  'peer:leave': (p: { id: string }) => void
  'peer:update': (p: Pick<Peer, 'id' | 'seat' | 'room'>) => void
  moves: (m: PeerMove[]) => void
  seat: (s: { seat: string; by: string | null }) => void
  call: (c: { room: string; state: CallState | null }) => void
  'call:removed': (c: { room: string; reason: string }) => void
  correct: (c: { x: number; y: number; facing: Facing; seq: number }) => void
  kicked: (k: { reason: string }) => void
}

export interface ClientEvents {
  hello: (h: Hello, ack: (r: Ack<{ welcome: Welcome }>) => void) => void
  move: (m: Move) => void
  'seat:claim': (s: SeatClaim, ack: (r: Ack) => void) => void
  'seat:release': () => void
  'call:start': (ack: (r: Ack<{ grant: CallGrant }>) => void) => void
  'call:join': (ack: (r: Ack<{ grant: CallGrant }>) => void) => void
  'call:leave': () => void
}

/** LiveKit room name for one campus room's call */
export const livekitRoomName = (map: string, room: string) => `${map.split('-')[0]}:${room}`
