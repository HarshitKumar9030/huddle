import { cookies } from 'next/headers'
import { currentGuest, ticketFor, sameOrigin, NO_STORE, COOKIE } from '@/lib/server/entry'
import { DEV_PROFILE_COOKIE, encodeProfile, validProfile } from '@/lib/dev-identity'

export const dynamic = 'force-dynamic'

/**
 * Edit profile: display name and avatar. Development guests keep it in an httpOnly cookie on
 * this browser; signed-in accounts will store it on the user record. Returns a fresh ticket so
 * the world server can show the change to everyone at once.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ reason: 'forbidden' }, { status: 403, headers: NO_STORE })
  const who = await currentGuest(false)
  if (!who) return Response.json({ reason: 'sign-in-required' }, { status: 401, headers: NO_STORE })
  let body: unknown
  try { body = await req.json() } catch { body = null }
  const p = validProfile(body)
  if (!p) return Response.json({ reason: 'Use a name of 2 to 32 characters and pick an avatar.' }, { status: 400, headers: NO_STORE })
  ;(await cookies()).set(DEV_PROFILE_COOKIE, encodeProfile(p), COOKIE)
  const next = { ...who, displayName: p.name, avatarIndex: p.avatar }
  return Response.json({ ticket: ticketFor(next), identity: next }, { headers: NO_STORE })
}
