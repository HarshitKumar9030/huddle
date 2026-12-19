import type { Membership, Role } from './model.ts'

/**
 * What each role may do. Checked on the server against the stored membership;
 * a role or capability sent by a client is never trusted.
 */
export const CAPABILITIES = [
  'campus.enter',
  'chat.read',
  'chat.write',
  'room.speak',
  'room.present',
  'room.moderate',
  'members.invite',
  'members.suspend',
  'members.setRole',
  'workspace.configure',
  'audit.read',
] as const
export type Capability = (typeof CAPABILITIES)[number]

const BASE: Capability[] = ['campus.enter', 'chat.read', 'chat.write', 'room.speak']

export const ROLE_CAPABILITIES: Record<Role, ReadonlySet<Capability>> = {
  guest: new Set<Capability>(['campus.enter', 'chat.read', 'room.speak']),
  student: new Set<Capability>(BASE),
  staff: new Set<Capability>([...BASE, 'room.present', 'room.moderate', 'members.invite']),
  admin: new Set<Capability>([...BASE, 'room.present', 'room.moderate', 'members.invite', 'members.suspend', 'members.setRole', 'audit.read']),
  owner: new Set<Capability>(CAPABILITIES),
}

/** Role ranking: an actor may only act on members strictly below them (owners on anyone but the last owner). */
export const RANK: Record<Role, number> = { guest: 0, student: 1, staff: 2, admin: 3, owner: 4 }

/** A suspended or removed membership can do nothing at all. */
export function can(m: Pick<Membership, 'role' | 'status'> | null | undefined, cap: Capability): boolean {
  if (!m || m.status !== 'active') return false
  return ROLE_CAPABILITIES[m.role].has(cap)
}

export type ManageCheck = { ok: true } | { ok: false; reason: string }

/** Can `actor` change `target`'s role to `next` (or suspend them when next is undefined)? */
export function canManage(
  actor: Pick<Membership, 'role' | 'status' | 'userId'>,
  target: Pick<Membership, 'role' | 'userId'>,
  opts: { next?: Role; owners?: number } = {},
): ManageCheck {
  if (actor.status !== 'active') return { ok: false, reason: 'Your membership is not active.' }
  if (actor.userId === target.userId) return { ok: false, reason: 'You cannot change your own role or suspend yourself.' }
  const need: Capability = opts.next ? 'members.setRole' : 'members.suspend'
  if (!can(actor, need)) return { ok: false, reason: 'Your role cannot do that.' }
  if (actor.role !== 'owner' && RANK[target.role] >= RANK[actor.role]) return { ok: false, reason: 'You can only manage members below your role.' }
  if (opts.next && actor.role !== 'owner' && RANK[opts.next] >= RANK[actor.role]) return { ok: false, reason: 'You cannot grant a role at or above your own.' }
  if (target.role === 'owner' && (opts.owners ?? 1) <= 1) return { ok: false, reason: 'A workspace must keep at least one owner.' }
  return { ok: true }
}
