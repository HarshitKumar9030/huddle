import { isEmail, normalizeEmail } from '@huddle/auth'
import { invitation, mailerFromEnv, MailError } from '@huddle/mail'
import { DataError } from '@huddle/data/mongo'
import { NO_STORE, sameOrigin } from '@/lib/server/entry'
import { canInviteAs, opsActor } from '@/lib/server/ops'

export const dynamic = 'force-dynamic'

const ROLE_WORDS = { admin: 'an admin', staff: 'staff', student: 'a student', guest: 'a guest' } as const

/** Invite someone by email, or withdraw an open invitation. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ reason: 'forbidden' }, { status: 403, headers: NO_STORE })
  const ops = await opsActor('members.invite')
  if (!ops) return Response.json({ reason: 'Only owners, admins and staff can invite.' }, { status: 403, headers: NO_STORE })
  const { cfg, r, workspaceId, me, userId } = ops
  const body = (await req.json().catch(() => null)) as { action?: unknown; email?: unknown; role?: unknown; id?: unknown } | null

  if (body?.action === 'revoke') {
    const ok = typeof body.id === 'string' && (await r.revokeInvite(workspaceId, body.id))
    if (ok) await r.audit(workspaceId, userId, 'invitation.revoke', null, { invitation: body.id as string })
    return Response.json(ok ? { ok: true } : { reason: 'That invitation is already closed.' }, { status: ok ? 200 : 404, headers: NO_STORE })
  }

  const raw = typeof body?.email === 'string' ? body.email : ''
  if (!isEmail(raw)) return Response.json({ reason: 'Enter a valid email address.' }, { status: 400, headers: NO_STORE })
  const role = body?.role as keyof typeof ROLE_WORDS
  if (!(role in ROLE_WORDS) || !canInviteAs(me.role, role)) return Response.json({ reason: 'You can only invite people below your own role.' }, { status: 403, headers: NO_STORE })
  const email = normalizeEmail(raw)
  const existing = await r.userByEmail(email)
  if (existing && (await r.membership(workspaceId, existing._id))) return Response.json({ reason: 'That person is already a member.' }, { status: 409, headers: NO_STORE })
  try {
    await r.invite(workspaceId, email, role, userId)
  } catch (e) {
    if (e instanceof DataError) return Response.json({ reason: e.message }, { status: 409, headers: NO_STORE })
    throw e
  }
  const inviter = (await r.userById(userId))?.preferredName ?? 'An administrator'
  try {
    await mailerFromEnv().send(invitation(email, `${cfg.publicUrl}/signin`, { workspace: cfg.org, inviter, role: ROLE_WORDS[role] }, { org: cfg.org }))
  } catch (e) {
    console.error('invitation mail failed', e instanceof MailError ? e.code : 'error')
    return Response.json({ ok: true, warning: 'Invitation saved, but the email didn’t send. They can still sign in at /signin with that address.' }, { headers: NO_STORE })
  }
  await r.audit(workspaceId, userId, 'invitation.create', null, { role })
  return Response.json({ ok: true }, { headers: NO_STORE })
}
