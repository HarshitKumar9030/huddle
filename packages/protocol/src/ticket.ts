import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

/**
 * Join tickets: the web server (which knows who you are) signs a short-lived ticket, the world
 * server verifies it. Server-only: never import this from browser code.
 * Format: base64url(json).base64url(hmac-sha256(json))
 */
export const TicketClaims = z.object({
  sub: z.string().min(1).max(80),
  name: z.string().min(1).max(60),
  avatar: z.number().int().min(0).max(10_000),
  kind: z.enum(['dev', 'user']),
  role: z.enum(['admin', 'moderator', 'member']).default('member'),
  exp: z.number().int(),
})
export type TicketClaims = z.infer<typeof TicketClaims>

export const TICKET_TTL_S = 120
const MIN_SECRET = 32

function key(secret: string) {
  if (secret.length < MIN_SECRET) throw new Error(`Ticket secret must be at least ${MIN_SECRET} characters.`)
  return secret
}
const b64 = (s: Buffer | string) => Buffer.from(s).toString('base64url')

export function signTicket(claims: Omit<TicketClaims, 'exp' | 'role'> & { role?: TicketClaims['role'] }, secret: string, now = Date.now()): string {
  const body = JSON.stringify({ role: 'member', ...claims, exp: Math.floor(now / 1000) + TICKET_TTL_S })
  const mac = createHmac('sha256', key(secret)).update(body).digest()
  return `${b64(body)}.${b64(mac)}`
}

export function verifyTicket(ticket: string, secret: string, now = Date.now()): TicketClaims | null {
  const [p, m] = ticket.split('.')
  if (!p || !m) return null
  let body: string
  try { body = Buffer.from(p, 'base64url').toString('utf8') } catch { return null }
  const want = createHmac('sha256', key(secret)).update(body).digest()
  const got = Buffer.from(m, 'base64url')
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null
  let json: unknown
  try { json = JSON.parse(body) } catch { return null }
  const c = TicketClaims.safeParse(json)
  if (!c.success || c.data.exp * 1000 < now) return null
  return c.data
}

/** Development fallback secret: refused in production by every caller. */
export const DEV_TICKET_SECRET = 'huddle-development-ticket-secret-not-for-production'

export function ticketSecretFromEnv(env: Record<string, string | undefined> = process.env): string {
  const s = env.WORLD_TICKET_SECRET
  if (s) return key(s)
  if (env.NODE_ENV === 'production') throw new Error('WORLD_TICKET_SECRET must be set in production.')
  return DEV_TICKET_SECRET
}
