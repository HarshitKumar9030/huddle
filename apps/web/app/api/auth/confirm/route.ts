import { cookies } from 'next/headers'
import { domainAllowed } from '@huddle/auth'
import { DataError } from '@huddle/data/mongo'
import { accountConfig, db, nameFromEmail, SESSION_COOKIE, SESSION_COOKIE_OPTS } from '@/lib/server/accounts'
import { NO_STORE, sameOrigin } from '@/lib/server/entry'

export const dynamic = 'force-dynamic'

/**
 * Use a sign-in link. Called by the confirm page's button, never by opening the link, so mail
 * scanners that fetch links cannot spend it. Joins the workspace as owner, by invitation, or by
 * allowed domain; then starts a session.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ reason: 'forbidden' }, { status: 403, headers: NO_STORE })
  const cfg = accountConfig()
  if (!cfg) return Response.json({ reason: 'Sign-in is not set up on this server yet.' }, { status: 503, headers: NO_STORE })
  let token: unknown
  try { token = ((await req.json()) as { token?: unknown } | null)?.token } catch { token = null }
  const expired = Response.json({ reason: 'This link has expired or was already used. Ask for a new one.' }, { status: 400, headers: NO_STORE })
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return expired

  const { r, workspaceId } = await db(cfg)
  const userId = await r.consumeToken(token, 'sign-in')
  if (!userId) return expired
  await r.markVerified(userId)
  const user = (await r.userById(userId))!
  if (!(await r.identity('email-link', userId))) await r.linkIdentity(userId, 'email-link', userId, user.email).catch((e) => { if (!(e instanceof DataError)) throw e })
  if (!user.preferredName) await r.setPreferredName(userId, nameFromEmail(user.email))

  let m = await r.membership(workspaceId, userId)
  if (!m) {
    const join = async (role: 'owner' | 'student') => r.addMember(workspaceId, userId, role).catch(async (e) => {
      if (e instanceof DataError && e.code === 'already-member') return r.membership(workspaceId, userId)
      throw e
    })
    if (cfg.owners.includes(user.email)) m = await join('owner')
    else m = (await r.acceptInviteForEmail(workspaceId, user)) ?? (domainAllowed(user.email, cfg.allowedDomains) ? await join('student') : null)
    if (m) await r.audit(workspaceId, userId, 'membership.join', userId, { role: m.role })
  }
  if (!m || m.status !== 'active') {
    return Response.json({ reason: m ? 'Your access to this campus is paused. Ask an administrator.' : 'This email isn’t on the list for this campus. Ask an administrator for an invitation.' }, { status: 403, headers: NO_STORE })
  }

  const session = await r.createSession(userId, req.headers.get('user-agent'))
  ;(await cookies()).set(SESSION_COOKIE, session, SESSION_COOKIE_OPTS)
  await r.audit(workspaceId, userId, 'session.start', userId)
  return Response.json({ ok: true, next: '/campus' }, { headers: NO_STORE })
}
