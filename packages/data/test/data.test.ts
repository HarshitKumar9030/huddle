import { describe, expect, it } from 'vitest'
import { can, canManage, ROLE_CAPABILITIES, ROLES, INDEXES, COLLECTIONS, type Membership } from '../src/index.ts'

const m = (role: Membership['role'], status: Membership['status'] = 'active', userId: string = role): Pick<Membership, 'role' | 'status' | 'userId'> => ({ role, status, userId })

describe('capabilities', () => {
  it('suspended or removed members can do nothing', () => {
    for (const role of ROLES) {
      expect(can(m(role, 'suspended'), 'campus.enter')).toBe(false)
      expect(can(m(role, 'removed'), 'chat.read')).toBe(false)
    }
    expect(can(null, 'campus.enter')).toBe(false)
  })
  it('roles are nested: each role has everything the one below it has', () => {
    const order = ['guest', 'student', 'staff', 'admin', 'owner'] as const
    for (let i = 1; i < order.length; i++)
      for (const cap of ROLE_CAPABILITIES[order[i - 1]!]) expect(ROLE_CAPABILITIES[order[i]!].has(cap), `${order[i]} ⊇ ${order[i - 1]} (${cap})`).toBe(true)
  })
  it('guests read but do not write chat', () => {
    expect(can(m('guest'), 'chat.read')).toBe(true)
    expect(can(m('guest'), 'chat.write')).toBe(false)
  })
})

describe('canManage', () => {
  it('admins manage students and staff, not admins or owners', () => {
    expect(canManage(m('admin', 'active', 'a'), { role: 'student', userId: 's' }).ok).toBe(true)
    expect(canManage(m('admin', 'active', 'a'), { role: 'staff', userId: 't' }).ok).toBe(true)
    expect(canManage(m('admin', 'active', 'a'), { role: 'admin', userId: 'b' }).ok).toBe(false)
    expect(canManage(m('admin', 'active', 'a'), { role: 'owner', userId: 'o' }).ok).toBe(false)
  })
  it('no one promotes to or above their own role, except owners', () => {
    expect(canManage(m('admin', 'active', 'a'), { role: 'student', userId: 's' }, { next: 'admin' }).ok).toBe(false)
    expect(canManage(m('owner', 'active', 'o'), { role: 'student', userId: 's' }, { next: 'admin' }).ok).toBe(true)
  })
  it('staff cannot suspend; nobody manages themself; the last owner stays', () => {
    expect(canManage(m('staff', 'active', 't'), { role: 'student', userId: 's' }).ok).toBe(false)
    expect(canManage(m('owner', 'active', 'o'), { role: 'owner', userId: 'o' }).ok).toBe(false)
    expect(canManage(m('owner', 'active', 'o'), { role: 'owner', userId: 'p' }, { owners: 1 }).ok).toBe(false)
    expect(canManage(m('owner', 'active', 'o'), { role: 'owner', userId: 'p' }, { owners: 2 }).ok).toBe(true)
  })
  it('a suspended admin can do nothing', () => {
    expect(canManage(m('admin', 'suspended', 'a'), { role: 'student', userId: 's' }).ok).toBe(false)
  })
})

describe('indexes', () => {
  const find = (c: string, name: string) => INDEXES.find((i) => i.collection === c && i.name === name)
  it('enforce the identity and membership invariants', () => {
    expect(find(COLLECTIONS.identities, 'provider_subject_unique')).toMatchObject({ unique: true, key: { provider: 1, subject: 1 } })
    expect(find(COLLECTIONS.memberships, 'workspace_user_unique')).toMatchObject({ unique: true, key: { workspaceId: 1, userId: 1 } })
    expect(find(COLLECTIONS.users, 'email_unique')?.unique).toBe(true)
  })
  it('expire sessions and tokens with TTL indexes on a single date field', () => {
    for (const c of [COLLECTIONS.sessions, COLLECTIONS.tokens, COLLECTIONS.invitations]) {
      const ttl = INDEXES.find((i) => i.collection === c && i.expireAfterSeconds !== undefined)
      expect(ttl, c).toBeDefined()
      expect(Object.keys(ttl!.key)).toEqual(['expiresAt'])
    }
  })
  it('names are unique per collection', () => {
    const seen = new Set<string>()
    for (const i of INDEXES) {
      const k = `${i.collection}/${i.name}`
      expect(seen.has(k), k).toBe(false)
      seen.add(k)
    }
  })
})
