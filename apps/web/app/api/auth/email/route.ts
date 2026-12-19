import { hit, isEmail, LIMITS, normalizeEmail } from '@huddle/auth'
import { mailerFromEnv, signInLink, MailError } from '@huddle/mail'
import { accountConfig, admissible, db, limiter } from '@/lib/server/accounts'
import { clientIp, NO_STORE, sameOrigin } from '@/lib/server/entry'

export const dynamic = 'force-dynamic'

/**
 * Ask for a sign-in link. The answer is the same whether or not the address may sign in, so
 * nobody can learn who is a member. Only admissible addresses get an email.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ reason: 'forbidden' }, { status: 403, headers: NO_STORE })
  const cfg = accountConfig()
  if (!cfg) return Response.json({ reason: 'Sign-in is not set up on this server yet.' }, { status: 503, headers: NO_STORE })
  let raw: unknown
  try { raw = ((await req.json()) as { email?: unknown } | null)?.email } catch { raw = null }
  if (typeof raw !== 'string' || raw.length > 254 || !isEmail(raw)) return Response.json({ reason: 'Enter a valid email address.' }, { status: 400, headers: NO_STORE })
  const email = normalizeEmail(raw)

  const byIp = await hit(limiter, `signin:ip:${clientIp(req)}`, LIMITS.signInPerIp)
  const byEmail = await hit(limiter, `signin:email:${email}`, LIMITS.signInLinkPerEmail)
  const blocked = !byIp.ok ? byIp : !byEmail.ok ? byEmail : null
  if (blocked) {
    return Response.json({ reason: 'Too many tries. Wait a few minutes, then ask again.' }, { status: 429, headers: { ...NO_STORE, 'retry-after': String(Math.ceil(blocked.retryAfterMs / 1000)) } })
  }

  if (await admissible(cfg, email)) {
    const { r } = await db(cfg)
    const user = (await r.userByEmail(email)) ?? (await r.createUser(email, null).catch(async () => (await r.userByEmail(email))!))
    const token = await r.issueToken(user._id, 'sign-in')
    // the token rides in the fragment-free query of our own confirm page; the page asks for a click before it is used
    const url = `${cfg.publicUrl}/signin/confirm?token=${encodeURIComponent(token)}`
    try {
      await mailerFromEnv().send(signInLink(email, url, { org: cfg.org }))
    } catch (e) {
      console.error('sign-in mail failed', e instanceof MailError ? e.code : 'error')
      return Response.json({ reason: 'We couldn’t send the email just now. Try again in a minute.' }, { status: 503, headers: NO_STORE })
    }
  }
  return Response.json({ ok: true }, { headers: NO_STORE })
}
