import { cookies } from 'next/headers'
import { Role } from '@huddle/protocol'
import { currentGuest, ticketFor, sameOrigin, NO_STORE, COOKIE } from '@/lib/server/entry'
import { DEV_ROLE_COOKIE } from '@/lib/dev-identity'

export const dynamic = 'force-dynamic'

/**
 * Development only: try the campus as an admin, moderator or member. Production answers 404;
 * real roles come from workspace memberships.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ reason: 'forbidden' }, { status: 403, headers: NO_STORE })
  const who = await currentGuest(false)
  // accounts get their role from the workspace membership, never from this switch
  if (!who || who.kind !== 'development') return new Response(null, { status: 404, headers: NO_STORE })
  let body: unknown
  try { body = await req.json() } catch { body = null }
  const role = Role.safeParse((body as { role?: unknown } | null)?.role)
  if (!role.success) return Response.json({ reason: 'bad-request' }, { status: 400, headers: NO_STORE })
  ;(await cookies()).set(DEV_ROLE_COOKIE, role.data, COOKIE)
  const next = { ...who, role: role.data }
  return Response.json({ ticket: ticketFor(next), identity: next }, { headers: NO_STORE })
}
