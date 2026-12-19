import { randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { signTicket, ticketSecretFromEnv } from '@huddle/protocol/ticket'
import { devGuest, devIdentityAvailable, validGuestId, DEV_GUEST_COOKIE, DEV_PROFILE_COOKIE, DEV_ROLE_COOKIE, type DevIdentity } from '@/lib/dev-identity'

export const NO_STORE = { 'cache-control': 'no-store' }
export const COOKIE = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: 60 * 60 * 24 * 30 }
export const worldUrl = () => process.env.NEXT_PUBLIC_WORLD_URL ?? 'http://localhost:3101'

/**
 * Who this request is, decided on the server. Until credential sign-in lands only the
 * development guest exists, and it is null in production (fail closed).
 */
export async function currentGuest(create: boolean): Promise<DevIdentity | null> {
  if (!devIdentityAvailable()) return null
  const jar = await cookies()
  let guest = jar.get(DEV_GUEST_COOKIE)?.value
  if (!validGuestId(guest)) {
    if (!create) return null
    guest = randomBytes(12).toString('hex')
    jar.set(DEV_GUEST_COOKIE, guest, COOKIE)
  }
  return devGuest(guest, { profile: jar.get(DEV_PROFILE_COOKIE)?.value, role: jar.get(DEV_ROLE_COOKIE)?.value })
}

export const ticketFor = (who: DevIdentity) =>
  signTicket({ sub: who.id, name: who.displayName, avatar: who.avatarIndex, kind: 'dev', role: who.role }, ticketSecretFromEnv())

/** state-changing requests must come from our own pages */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  return !!origin && origin === new URL(req.url).origin
}
