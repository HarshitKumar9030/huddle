import { can, RANK, type Capability, type Role } from '@huddle/data'
import { accountConfig, db } from '@/lib/server/accounts'
import { currentAccount } from '@/lib/server/entry'

/**
 * The ops panel is for owners and admins. Every request re-reads the caller's membership from the
 * database; nothing the browser says about roles is trusted.
 */
export async function opsActor(cap: Capability = 'audit.read') {
  const cfg = accountConfig()
  if (!cfg) return null
  const account = await currentAccount().catch(() => null)
  if (!account) return null
  const { r, workspaceId } = await db(cfg)
  const me = await r.membership(workspaceId, account.userId)
  if (!me || !can(me, cap)) return null
  return { cfg, r, workspaceId, me, userId: account.userId }
}

/** Owners may invite anyone but another owner; everyone else only below their own role. */
export const canInviteAs = (actor: Role, role: Role) => role !== 'owner' && (actor === 'owner' || RANK[role] < RANK[actor])
