import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { connect, migrate, repos, DataError, type Store, type Repos } from '../src/mongo/index.ts'
import { INDEXES } from '../src/index.ts'

// Runs against the compose replica set. Each run uses a throwaway database and drops it.
const URI = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27027/?replicaSet=rs0'
let store: Store
let r: Repos
let now = new Date('2026-12-19T10:00:00Z')
const clock = () => now
const advance = (ms: number) => { now = new Date(now.getTime() + ms) }

beforeAll(async () => {
  store = await connect(URI, `huddle_test_${randomBytes(4).toString('hex')}`)
  await migrate(store.db)
  r = repos(store.db, clock)
})
afterAll(async () => {
  await store?.db.dropDatabase()
  await store?.close()
})

describe('migrate', () => {
  it('creates every index and is idempotent', async () => {
    const again = await migrate(store.db)
    expect(again.created).toEqual([])
    expect(again.existing.length).toBe(INDEXES.length)
  })
})

describe('users and identities', () => {
  it('normalizes email and refuses duplicates', async () => {
    const u = await r.createUser('  Maya.Chen@Zenith.Example ', 'hash')
    expect(u.email).toBe('maya.chen@zenith.example')
    await expect(r.createUser('maya.chen@zenith.example', 'hash')).rejects.toMatchObject({ code: 'email-taken' })
  })
  it('never links one provider subject to two users', async () => {
    const a = await r.createUser('a@zenith.example', null)
    const b = await r.createUser('b@zenith.example', null)
    await r.linkIdentity(a._id, 'google', 'sub-123', a.email)
    await expect(r.linkIdentity(b._id, 'google', 'sub-123', b.email)).rejects.toBeInstanceOf(DataError)
  })
})

describe('sessions', () => {
  it('store only hashes and resolve the raw token', async () => {
    const u = await r.createUser('s1@zenith.example', 'hash')
    const token = await r.createSession(u._id, 'test')
    const raw = await store.db.collection('sessions').findOne({ userId: u._id })
    expect(JSON.stringify(raw)).not.toContain(token)
    expect((await r.resolveSession(token))?.user._id).toBe(u._id)
    expect(await r.resolveSession(token + 'x')).toBeNull()
  })
  it('expire when idle, and a password change ends them', async () => {
    const u = await r.createUser('s2@zenith.example', 'hash')
    const t1 = await r.createSession(u._id)
    advance(15 * 24 * 3600_000)
    expect(await r.resolveSession(t1)).toBeNull()
    const t2 = await r.createSession(u._id)
    await r.setPassword(u._id, 'new-hash')
    expect(await r.resolveSession(t2)).toBeNull()
    expect(await r.resolveSession(await r.createSession(u._id))).not.toBeNull()
  })
})

describe('one-time tokens', () => {
  it('are single use, even when consumed concurrently', async () => {
    const u = await r.createUser('t1@zenith.example', 'hash')
    const tok = await r.issueToken(u._id, 'reset-password')
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => r.consumeToken(tok, 'reset-password')))
    expect(results.filter(Boolean)).toEqual([u._id])
  })
  it('expire, are purpose bound, and a newer one retires the older', async () => {
    const u = await r.createUser('t2@zenith.example', 'hash')
    const old = await r.issueToken(u._id, 'verify-email')
    const fresh = await r.issueToken(u._id, 'verify-email')
    expect(await r.consumeToken(old, 'verify-email')).toBeNull()
    expect(await r.consumeToken(fresh, 'reset-password')).toBeNull()
    const reset = await r.issueToken(u._id, 'reset-password')
    advance(31 * 60_000)
    expect(await r.consumeToken(reset, 'reset-password')).toBeNull()
    expect(await r.consumeToken(fresh, 'verify-email')).toBe(u._id)
  })
})

describe('memberships', () => {
  it('one per workspace; suspension revokes every session at once', async () => {
    const w = await r.createWorkspace(`zenith-${randomBytes(2).toString('hex')}`, 'Zenith School of AI', ['zenith.example'])
    const admin = await r.createUser('admin@zenith.example', 'hash')
    const u = await r.createUser('student@zenith.example', 'hash')
    await r.addMember(w._id, admin._id, 'admin')
    await r.addMember(w._id, u._id, 'student')
    await expect(r.addMember(w._id, u._id, 'staff')).rejects.toMatchObject({ code: 'already-member' })
    const s1 = await r.createSession(u._id), s2 = await r.createSession(u._id)
    await r.suspend(w._id, u._id, admin._id, 'test')
    expect(await r.resolveSession(s1)).toBeNull()
    expect(await r.resolveSession(s2)).toBeNull()
    expect((await r.membership(w._id, u._id))?.status).toBe('suspended')
    expect(await store.db.collection('audit_events').countDocuments({ action: 'membership.suspend', targetId: u._id })).toBe(1)
  })
  it('invitations need a verified matching email and accept once', async () => {
    const w = await r.createWorkspace(`inv-${randomBytes(2).toString('hex')}`, 'Invite test')
    const host = await r.createUser('host@zenith.example', 'hash')
    const { token } = await r.invite(w._id, 'Guest@Zenith.Example', 'guest', host._id)
    await expect(r.invite(w._id, 'guest@zenith.example', 'guest', host._id)).rejects.toMatchObject({ code: 'invite-open' })
    const other = await r.createUser('other@zenith.example', 'hash')
    await r.markVerified(other._id)
    expect(await r.acceptInvite(token, (await r.userById(other._id))!)).toBeNull()
    const guest = await r.createUser('guest@zenith.example', 'hash')
    expect(await r.acceptInvite(token, guest)).toBeNull() // not verified yet
    await r.markVerified(guest._id)
    const m = await r.acceptInvite(token, (await r.userById(guest._id))!)
    expect(m?.role).toBe('guest')
    expect(await r.acceptInvite(token, (await r.userById(guest._id))!)).toBeNull()
  })
})
