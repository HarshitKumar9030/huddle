import { canManage, ROLES, type Role } from '@huddle/data'
import { DataError } from '@huddle/data/mongo'
import { NO_STORE, sameOrigin } from '@/lib/server/entry'
import { opsActor } from '@/lib/server/ops'

export const dynamic = 'force-dynamic'

/** Change a member's role, suspend them, or let them back in. Checked against the caller's own role. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ reason: 'forbidden' }, { status: 403, headers: NO_STORE })
  const ops = await opsActor('members.setRole')
  if (!ops) return Response.json({ reason: 'Only owners and admins can do that.' }, { status: 403, headers: NO_STORE })
  const body = (await req.json().catch(() => null)) as { userId?: unknown; action?: unknown; role?: unknown } | null
  const userId = typeof body?.userId === 'string' ? body.userId : ''
  const action = body?.action
  const { r, workspaceId, me } = ops
  const target = userId ? await r.membership(workspaceId, userId) : null
  if (!target) return Response.json({ reason: 'No such member.' }, { status: 404, headers: NO_STORE })
  const owners = await r.countOwners(workspaceId)
  const fail = (reason: string) => Response.json({ reason }, { status: 403, headers: NO_STORE })

  if (action === 'role') {
    const role = body?.role as Role
    if (!ROLES.includes(role)) return Response.json({ reason: 'Pick a role.' }, { status: 400, headers: NO_STORE })
    const ok = canManage(me, target, { next: role, owners })
    if (!ok.ok) return fail(ok.reason)
    // demoting the last owner is refused above; promoting to owner is owners-only (rank check)
    await r.setRole(workspaceId, userId, role)
    await r.audit(workspaceId, me.userId, 'membership.setRole', userId, { from: target.role, to: role })
  } else if (action === 'suspend') {
    const ok = canManage(me, target, { owners })
    if (!ok.ok) return fail(ok.reason)
    try { await r.suspend(workspaceId, userId, me.userId, 'Suspended from the ops panel') } catch (e) { if (e instanceof DataError) return fail(e.message); throw e }
  } else if (action === 'reinstate') {
    const ok = canManage(me, target, { owners })
    if (!ok.ok) return fail(ok.reason)
    await r.reinstate(workspaceId, userId, me.userId)
  } else {
    return Response.json({ reason: 'Unknown action.' }, { status: 400, headers: NO_STORE })
  }
  return Response.json({ ok: true }, { headers: NO_STORE })
}
