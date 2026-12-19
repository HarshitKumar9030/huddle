import { randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { signTicket, ticketSecretFromEnv } from '@huddle/protocol/ticket'
import { devGuest, devIdentityAvailable, validGuestId, DEV_GUEST_COOKIE, DEV_PROFILE_COOKIE, DEV_ROLE_COOKIE } from '@/lib/dev-identity'
import type { Identity } from '@/lib/identity'
import { accountConfig, accountIdentity, db, SESSION_COOKIE } from '@/lib/server/accounts'

export const NO_STORE = { 'cache-control': 'no-store' }
export const COOKIE = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: 60 * 60 * 24 * 30 }
export const worldUrl = () => process.env.NEXT_PUBLIC_WORLD_URL ?? 'http://localhost:3101'

/** The signed-in account behind this request's session cookie, or null. */
export async function currentAccount(): Promise<{ identity: Identity; userId: string } | null> {
  const cfg = accountConfig()
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!cfg || !token || token.length > 100) return null
  const { r } = await db(cfg)
  const s = await r.resolveSession(token)
  if (!s) return null
  const identity = await accountIdentity(cfg, s.user)
  return identity ? { identity, userId: s.user._id } : null
}

/**
 * Who this request is, decided on the server. A signed-in account wins; otherwise, in development
 * only, a labelled guest for this browser. Production without a session is null (fail closed).
 */
export async function currentGuest(create: boolean): Promise<Identity | null> {
  const account = await currentAccount().catch(() => null)
  if (account) return account.identity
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

export const ticketFor = (who: Identity) =>
  signTicket(
    { sub: who.id, name: who.displayName, avatar: who.avatarIndex, kind: who.kind === 'account' ? 'user' : 'dev', role: who.role },
    ticketSecretFromEnv(),
  )

/** state-changing requests must come from our own pages */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  return !!origin && origin === new URL(req.url).origin
}

/** the client address, from the reverse proxy (Caddy sets X-Forwarded-For) */
export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}
