import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { io as connect, type Socket } from 'socket.io-client'
import { signTicket } from '@huddle/protocol/ticket'
import { PROTOCOL_VERSION, type ClientEvents, type ServerEvents, type Welcome } from '@huddle/protocol'
import { startWorld, loadManifest } from '../src/server.ts'

const SECRET = 's'.repeat(40)
const manifest = loadManifest()
const world = startWorld({ production: false, origin: '*', ticketSecret: SECRET, livekit: { apiUrl: 'http://127.0.0.1:1', publicUrl: 'ws://127.0.0.1:1', key: 'k', secret: 'x'.repeat(32) }, redisUrl: null }, { manifest })
let port = 0
const clients: Socket[] = []

function client(sub: string, ticket = signTicket({ sub, name: sub, avatar: 1, kind: 'dev' }, SECRET)) {
  const s: Socket<ServerEvents, ClientEvents> = connect(`http://127.0.0.1:${port}`, { auth: { ticket }, transports: ['websocket'], forceNew: true, reconnection: false })
  clients.push(s)
  return s
}
const hello = (s: Socket<ServerEvents, ClientEvents>, spawnSeat: string | null) =>
  new Promise<Welcome>((res, rej) => s.emit('hello', { protocol: PROTOCOL_VERSION, map: manifest.version, spawnSeat }, (r) => (r.ok ? res(r.welcome) : rej(new Error(r.reason)))))

beforeAll(async () => { port = await world.listen(0) })
afterAll(async () => { clients.forEach((c) => c.close()); await world.close() })

describe('world server', () => {
  it('rejects a forged ticket', async () => {
    const s = client('x', 'forged.ticket')
    const err = await new Promise<Error>((r) => s.on('connect_error', r))
    expect(err.message).toBe('unauthorized')
  })

  it('two people see each other, seats sync, and spawn falls back when taken', async () => {
    const a = client('alice')
    const wa = await hello(a, 'leighton:d010')
    expect(wa.spawn).toMatchObject({ seat: 'leighton:d010', fallback: null })
    const joined = new Promise((r) => a.on('peer:join', r))
    const b = client('bob')
    const wb = await hello(b, 'leighton:d010')
    expect(wb.spawn.fallback).toBe('taken')
    expect(wb.peers.map((p) => p.id)).toContain('alice')
    expect(wb.seats['leighton:d010']).toBe('alice')
    expect(await joined).toMatchObject({ id: 'bob', seat: wb.spawn.seat })
  })

  it('a call started in a room is visible to the room and joinable', async () => {
    const [a, b] = [clients[1]!, clients[2]!]
    const seen = new Promise<unknown>((r) => b.on('call', r))
    // the media server is unreachable in this test, but grants are signed locally
    const started = await new Promise<{ ok: boolean; grant?: { livekitRoom: string; token: string } }>((r) => a.emit('call:start', r))
    expect(started.ok).toBe(true)
    expect(started.grant!.livekitRoom).toMatch(/:leighton$/)
    expect(await seen).toMatchObject({ room: 'leighton', state: { participants: [{ id: 'alice' }] } })
    const joined = await new Promise<{ ok: boolean }>((r) => b.emit('call:join', r))
    expect(joined.ok).toBe(true)
    expect(world.state.calls.get('leighton')!.participants.map((p) => p.id)).toEqual(['alice', 'bob'])
  })

  it('disconnecting frees the seat and leaves the call', async () => {
    const a = clients[1]!
    const b = clients[2]!
    const update = new Promise<unknown>((r) => b.on('peer:leave', r))
    a.close()
    expect(await update).toEqual({ id: 'alice' })
    expect(world.state.seats.has('leighton:d010')).toBe(false)
    expect(world.state.calls.get('leighton')!.participants.map((p) => p.id)).toEqual(['bob'])
  })
})
