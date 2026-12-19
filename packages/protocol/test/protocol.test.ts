import { describe, expect, it } from 'vitest'
import { Hello, Move } from '../src/index.ts'
import { signTicket, verifyTicket, ticketSecretFromEnv, DEV_TICKET_SECRET } from '../src/ticket.ts'

const SECRET = 'x'.repeat(40)
const claims = { sub: 'u1', name: 'Curious Otter', avatar: 3, kind: 'dev' as const }

describe('tickets', () => {
  it('round trips and expires', () => {
    const t = signTicket(claims, SECRET, 1_000_000)
    expect(verifyTicket(t, SECRET, 1_000_000)).toMatchObject(claims)
    expect(verifyTicket(t, SECRET, 1_000_000 + 121_000)).toBeNull()
  })
  it('rejects tampering and the wrong secret', () => {
    const t = signTicket(claims, SECRET)
    const [p, m] = t.split('.')
    const forged = Buffer.from(Buffer.from(p!, 'base64url').toString().replace('u1', 'admin')).toString('base64url')
    expect(verifyTicket(`${forged}.${m}`, SECRET)).toBeNull()
    expect(verifyTicket(t, 'y'.repeat(40))).toBeNull()
    expect(verifyTicket('garbage', SECRET)).toBeNull()
  })
  it('production requires a real secret', () => {
    expect(() => ticketSecretFromEnv({ NODE_ENV: 'production' })).toThrow(/must be set/)
    expect(() => ticketSecretFromEnv({ NODE_ENV: 'production', WORLD_TICKET_SECRET: 'short' })).toThrow(/at least/)
    expect(ticketSecretFromEnv({ NODE_ENV: 'development' })).toBe(DEV_TICKET_SECRET)
  })
})

describe('messages', () => {
  it('validates hello and move', () => {
    expect(Hello.safeParse({ protocol: 1, map: 'zenith-3.1', spawnSeat: null }).success).toBe(true)
    expect(Hello.safeParse({ protocol: 2, map: 'zenith-3.1', spawnSeat: null }).success).toBe(false)
    expect(Move.safeParse({ seq: 1, x: 10, y: 10, facing: 'up', moving: true }).success).toBe(true)
    expect(Move.safeParse({ seq: 1, x: NaN, y: 10, facing: 'up', moving: true }).success).toBe(false)
    expect(Move.safeParse({ seq: 1, x: 1, y: 1, facing: 'sideways', moving: true }).success).toBe(false)
  })
})
