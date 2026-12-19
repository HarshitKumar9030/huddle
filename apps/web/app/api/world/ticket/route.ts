import { randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { signTicket, ticketSecretFromEnv } from '@huddle/protocol/ticket'
import { devGuest, devIdentityAvailable, validGuestId, DEV_GUEST_COOKIE } from '@/lib/dev-identity'

export const dynamic = 'force-dynamic'

/**
 * A two-minute ticket for the world server. Identity is decided here, on the server.
 * Until credential sign-in lands, production answers 401 (fail closed).
 */
export async function GET() {
  if (!devIdentityAvailable()) return Response.json({ reason: 'sign-in-required' }, { status: 401, headers: { 'cache-control': 'no-store' } })
  const jar = await cookies()
  let guest = jar.get(DEV_GUEST_COOKIE)?.value
  if (!validGuestId(guest)) {
    guest = randomBytes(12).toString('hex')
    jar.set(DEV_GUEST_COOKIE, guest, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 })
  }
  const who = devGuest(guest)
  const ticket = signTicket({ sub: who.id, name: who.displayName, avatar: who.avatarIndex, kind: 'dev' }, ticketSecretFromEnv())
  return Response.json(
    { ticket, url: process.env.NEXT_PUBLIC_WORLD_URL ?? 'http://localhost:3101', identity: who },
    { headers: { 'cache-control': 'no-store' } },
  )
}
