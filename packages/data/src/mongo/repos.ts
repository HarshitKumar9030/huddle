import { randomUUID } from 'node:crypto'
import { MongoServerError, type Db } from 'mongodb'
import { hashToken, newToken, tokenUsable, normalizeEmail, TTL } from '@huddle/auth'
import {
  COLLECTIONS as C,
  type AuditEvent, type AvatarConfig, type Identity, type IdentityProvider, type Invitation, type Membership, type OneTimeToken,
  type Role, type Session, type TokenPurpose, type User, type Workspace,
} from '../model.ts'

export type DataErrorCode = 'email-taken' | 'identity-taken' | 'already-member' | 'not-found' | 'invite-open'
export class DataError extends Error {
  code: DataErrorCode
  constructor(code: DataErrorCode, message: string) { super(message); this.code = code }
}
const dup = (e: unknown) => e instanceof MongoServerError && e.code === 11000

/**
 * Repositories over one database. Every method that touches secrets takes or returns the raw token
 * exactly once; only hashes reach the database. Callers decide authorization; these enforce invariants.
 */
export function repos(db: Db, clock: () => Date = () => new Date()) {
  const users = db.collection<User>(C.users)
  const identities = db.collection<Identity>(C.identities)
  const memberships = db.collection<Membership>(C.memberships)
  const workspaces = db.collection<Workspace>(C.workspaces)
  const sessions = db.collection<Session>(C.sessions)
  const tokens = db.collection<OneTimeToken>(C.tokens)
  const invitations = db.collection<Invitation>(C.invitations)
  const audit = db.collection<AuditEvent>(C.audit)
  const avatars = db.collection<AvatarConfig>(C.avatars)

  const r = {
    async createWorkspace(slug: string, name: string, allowedDomains: string[] = []) {
      const w: Workspace = { _id: randomUUID(), slug, name, allowedDomains, createdAt: clock() }
      await workspaces.insertOne(w)
      return w
    },
    workspaceBySlug: (slug: string) => workspaces.findOne({ slug }),
    /** Find the deployment's workspace, creating it on first use; settings from the environment win. */
    async ensureWorkspace(slug: string, name: string, allowedDomains: string[]) {
      const now = clock()
      await workspaces.updateOne(
        { slug },
        { $set: { name, allowedDomains }, $setOnInsert: { _id: randomUUID(), slug, createdAt: now } },
        { upsert: true },
      ).catch((e) => { if (!dup(e)) throw e })
      return (await workspaces.findOne({ slug }))!
    },
    async audit(workspaceId: string | null, actorId: string | null, action: string, targetId: string | null, detail: AuditEvent['detail'] = {}) {
      await audit.insertOne({ _id: randomUUID(), workspaceId, actorId, action, targetId, at: clock(), detail })
    },

    async createUser(email: string, passwordHash: string | null) {
      const now = clock()
      const u: User = { _id: randomUUID(), email: normalizeEmail(email), emailVerifiedAt: null, preferredName: null, passwordHash, createdAt: now, updatedAt: now, sessionEpoch: 0 }
      try { await users.insertOne(u) } catch (e) { if (dup(e)) throw new DataError('email-taken', 'An account with that email already exists.'); throw e }
      if (passwordHash) await r.linkIdentity(u._id, 'password', u._id, u.email)
      return u
    },
    userByEmail: (email: string) => users.findOne({ email: normalizeEmail(email) }),
    userById: (id: string) => users.findOne({ _id: id }),
    async setPassword(userId: string, passwordHash: string) {
      // changing the password ends every other session
      await users.updateOne({ _id: userId }, { $set: { passwordHash, updatedAt: clock() }, $inc: { sessionEpoch: 1 } })
    },
    async markVerified(userId: string) {
      await users.updateOne({ _id: userId, emailVerifiedAt: null }, { $set: { emailVerifiedAt: clock(), updatedAt: clock() } })
    },
    async setPreferredName(userId: string, name: string) {
      await users.updateOne({ _id: userId }, { $set: { preferredName: name.trim().slice(0, 40), updatedAt: clock() } })
    },

    /** Never merges: a provider subject already linked to anyone is refused. */
    async linkIdentity(userId: string, provider: IdentityProvider, subject: string, email: string | null) {
      const i: Identity = { _id: randomUUID(), userId, provider, subject, email, createdAt: clock() }
      try { await identities.insertOne(i) } catch (e) { if (dup(e)) throw new DataError('identity-taken', 'That sign-in is already linked to an account.'); throw e }
      return i
    },
    identity: (provider: IdentityProvider, subject: string) => identities.findOne({ provider, subject }),

    async addMember(workspaceId: string, userId: string, role: Role) {
      const m: Membership = { _id: randomUUID(), workspaceId, userId, role, status: 'active', suspendedAt: null, suspendedReason: null, createdAt: clock() }
      try { await memberships.insertOne(m) } catch (e) { if (dup(e)) throw new DataError('already-member', 'Already a member of this workspace.'); throw e }
      return m
    },
    membership: (workspaceId: string, userId: string) => memberships.findOne({ workspaceId, userId }),
    countOwners: (workspaceId: string) => memberships.countDocuments({ workspaceId, role: 'owner', status: 'active' }),
    async setRole(workspaceId: string, userId: string, role: Role) {
      await memberships.updateOne({ workspaceId, userId }, { $set: { role } })
    },

    /** Suspension takes effect immediately: membership flips, the epoch bumps, every session is revoked. One transaction. */
    async suspend(workspaceId: string, userId: string, actorId: string, reason: string) {
      const session = db.client.startSession()
      try {
        await session.withTransaction(async () => {
          const now = clock()
          const res = await memberships.updateOne({ workspaceId, userId }, { $set: { status: 'suspended', suspendedAt: now, suspendedReason: reason.slice(0, 200) } }, { session })
          if (!res.matchedCount) throw new DataError('not-found', 'No such member.')
          await users.updateOne({ _id: userId }, { $inc: { sessionEpoch: 1 }, $set: { updatedAt: now } }, { session })
          await sessions.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: now } }, { session })
          await audit.insertOne({ _id: randomUUID(), workspaceId, actorId, action: 'membership.suspend', targetId: userId, at: now, detail: { reason: reason.slice(0, 200) } }, { session })
        })
      } finally { await session.endSession() }
    },
    async reinstate(workspaceId: string, userId: string, actorId: string) {
      const now = clock()
      await memberships.updateOne({ workspaceId, userId }, { $set: { status: 'active', suspendedAt: null, suspendedReason: null } })
      await audit.insertOne({ _id: randomUUID(), workspaceId, actorId, action: 'membership.reinstate', targetId: userId, at: now, detail: {} })
    },

    // ---------- sessions ----------
    /** Returns the raw cookie value once. */
    async createSession(userId: string, userAgent: string | null = null) {
      const u = await users.findOne({ _id: userId }, { projection: { sessionEpoch: 1 } })
      if (!u) throw new DataError('not-found', 'No such user.')
      const token = newToken()
      const now = clock()
      await sessions.insertOne({ _id: randomUUID(), userId, tokenHash: hashToken(token), epoch: u.sessionEpoch, createdAt: now, lastSeenAt: now, expiresAt: new Date(now.getTime() + TTL.sessionIdle), revokedAt: null, userAgent: userAgent?.slice(0, 200) ?? null })
      return token
    },
    /** Valid only if unrevoked, unexpired, under the absolute cap, and on the user's current epoch. Slides idle expiry. */
    async resolveSession(token: string) {
      const s = await sessions.findOne({ tokenHash: hashToken(token) })
      const now = clock()
      if (!s || s.revokedAt || s.expiresAt <= now || now.getTime() - s.createdAt.getTime() > TTL.sessionAbsolute) return null
      const u = await users.findOne({ _id: s.userId })
      if (!u || u.sessionEpoch !== s.epoch) return null
      if (now.getTime() - s.lastSeenAt.getTime() > 60_000)
        await sessions.updateOne({ _id: s._id }, { $set: { lastSeenAt: now, expiresAt: new Date(now.getTime() + TTL.sessionIdle) } })
      return { session: s, user: u }
    },
    async revokeSession(token: string) {
      await sessions.updateOne({ tokenHash: hashToken(token), revokedAt: null }, { $set: { revokedAt: clock() } })
    },
    async revokeAllSessions(userId: string) {
      const now = clock()
      await users.updateOne({ _id: userId }, { $inc: { sessionEpoch: 1 }, $set: { updatedAt: now } })
      await sessions.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: now } })
    },

    // ---------- one-time tokens (verify email, reset password) ----------
    async issueToken(userId: string, purpose: TokenPurpose) {
      const token = newToken()
      const now = clock()
      const ttl = purpose === 'verify-email' ? TTL.verifyEmail : purpose === 'sign-in' ? TTL.signIn : TTL.resetPassword
      // a new token for the same purpose retires older ones
      await tokens.updateMany({ userId, purpose, usedAt: null }, { $set: { usedAt: now } })
      await tokens.insertOne({ _id: randomUUID(), userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + ttl), usedAt: null, createdAt: now })
      return token
    },
    /** Atomic single use: two concurrent consumers cannot both succeed. */
    async consumeToken(token: string, purpose: TokenPurpose) {
      const now = clock()
      const t = await tokens.findOneAndUpdate(
        { tokenHash: hashToken(token), purpose, usedAt: null, expiresAt: { $gt: now } },
        { $set: { usedAt: now } },
        { returnDocument: 'before' },
      )
      return t && tokenUsable(t, now) ? t.userId : null
    },

    // ---------- ops panel (read side) ----------
    /** Everyone with a membership, newest first, with their latest visit. Never returns secrets. */
    async listMembers(workspaceId: string) {
      const ms = await memberships.find({ workspaceId }).sort({ createdAt: -1 }).limit(2000).toArray()
      const ids = ms.map((m) => m.userId)
      const us = await users.find({ _id: { $in: ids } }, { projection: { email: 1, preferredName: 1, emailVerifiedAt: 1 } }).toArray()
      const seen = await sessions.aggregate<{ _id: string; last: Date; live: number }>([
        { $match: { userId: { $in: ids } } },
        { $group: { _id: '$userId', last: { $max: '$lastSeenAt' }, live: { $sum: { $cond: [{ $and: [{ $eq: ['$revokedAt', null] }, { $gt: ['$expiresAt', clock()] }] }, 1, 0] } } } },
      ]).toArray()
      const u = new Map(us.map((x) => [x._id, x])), sn = new Map(seen.map((x) => [x._id, x]))
      return ms.map((m) => ({
        userId: m.userId,
        email: u.get(m.userId)?.email ?? '',
        name: u.get(m.userId)?.preferredName ?? null,
        role: m.role,
        status: m.status,
        joinedAt: m.createdAt,
        lastSeenAt: sn.get(m.userId)?.last ?? null,
        sessions: sn.get(m.userId)?.live ?? 0,
      }))
    },
    async stats(workspaceId: string) {
      const now = clock().getTime(), day = 86_400_000
      const since = (ms: number) => new Date(now - ms)
      const [byRole, members, suspended, invites, signIns7, joins7] = await Promise.all([
        memberships.aggregate<{ _id: Role; n: number }>([{ $match: { workspaceId, status: 'active' } }, { $group: { _id: '$role', n: { $sum: 1 } } }]).toArray(),
        memberships.find({ workspaceId }, { projection: { userId: 1 } }).toArray(),
        memberships.countDocuments({ workspaceId, status: 'suspended' }),
        invitations.countDocuments({ workspaceId, acceptedAt: null, revokedAt: null, expiresAt: { $gt: clock() } }),
        audit.countDocuments({ workspaceId, action: 'session.start', at: { $gt: since(7 * day) } }),
        audit.countDocuments({ workspaceId, action: 'membership.join', at: { $gt: since(7 * day) } }),
      ])
      const ids = members.map((m) => m.userId)
      const active = async (ms: number) => (await sessions.distinct('userId', { userId: { $in: ids }, lastSeenAt: { $gt: since(ms) } })).length
      const daily = await audit.aggregate<{ _id: string; n: number }>([
        { $match: { workspaceId, action: 'session.start', at: { $gt: since(14 * day) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$at' } }, n: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]).toArray()
      return {
        members: byRole.reduce((a, r) => a + r.n, 0),
        byRole: Object.fromEntries(byRole.map((r) => [r._id, r.n])) as Partial<Record<Role, number>>,
        suspended, invites, signIns7, joins7,
        active1: await active(day), active7: await active(7 * day),
        daily: daily.map((d) => ({ day: d._id, n: d.n })),
      }
    },
    recentAudit: (workspaceId: string, limit = 40) => audit.find({ workspaceId }).sort({ at: -1 }).limit(limit).toArray(),
    openInvites: (workspaceId: string) =>
      invitations.find({ workspaceId, acceptedAt: null, revokedAt: null, expiresAt: { $gt: clock() } }, { projection: { tokenHash: 0 } }).sort({ createdAt: -1 }).limit(200).toArray(),
    async revokeInvite(workspaceId: string, id: string) {
      const res = await invitations.updateOne({ _id: id, workspaceId, acceptedAt: null, revokedAt: null }, { $set: { revokedAt: clock() } })
      return res.modifiedCount === 1
    },

    // ---------- avatars ----------
    avatarFor: (userId: string) => avatars.findOne({ userId }),
    async setAvatarPreset(userId: string, presetIndex: number) {
      await avatars.updateOne(
        { userId },
        { $set: { presetIndex, generator: 'roster', appearance: {}, updatedAt: clock() }, $setOnInsert: { _id: randomUUID(), userId } },
        { upsert: true },
      )
    },

    // ---------- invitations ----------
    /** The open invitation for this email, if any. */
    openInvite: (workspaceId: string, email: string) =>
      invitations.findOne({ workspaceId, email: normalizeEmail(email), acceptedAt: null, revokedAt: null, expiresAt: { $gt: clock() } }),
    /** Accept the open invitation for a user whose email was just proven by a sign-in link. Atomic, single use. */
    async acceptInviteForEmail(workspaceId: string, user: Pick<User, '_id' | 'email' | 'emailVerifiedAt'>) {
      if (!user.emailVerifiedAt) return null
      const now = clock()
      const inv = await invitations.findOneAndUpdate(
        { workspaceId, email: user.email, acceptedAt: null, revokedAt: null, expiresAt: { $gt: now } },
        { $set: { acceptedAt: now } },
        { returnDocument: 'after' },
      )
      return inv ? r.addMember(workspaceId, user._id, inv.role) : null
    },
    async invite(workspaceId: string, email: string, role: Invitation['role'], invitedBy: string) {
      const token = newToken()
      const now = clock()
      const inv: Invitation = { _id: randomUUID(), workspaceId, email: normalizeEmail(email), role, tokenHash: hashToken(token), invitedBy, expiresAt: new Date(now.getTime() + TTL.invitation), acceptedAt: null, revokedAt: null, createdAt: now }
      try { await invitations.insertOne(inv) } catch (e) { if (dup(e)) throw new DataError('invite-open', 'There is already an open invitation for that email.'); throw e }
      return { invitation: inv, token }
    },
    /** Accept for a signed-in user whose verified email matches the invitation. Atomic and single use. */
    async acceptInvite(token: string, user: Pick<User, '_id' | 'email' | 'emailVerifiedAt'>) {
      if (!user.emailVerifiedAt) return null
      const now = clock()
      const inv = await invitations.findOneAndUpdate(
        { tokenHash: hashToken(token), email: user.email, acceptedAt: null, revokedAt: null, expiresAt: { $gt: now } },
        { $set: { acceptedAt: now } },
        { returnDocument: 'after' },
      )
      if (!inv) return null
      return r.addMember(inv.workspaceId, user._id, inv.role)
    },
  }
  return r
}
export type Repos = ReturnType<typeof repos>
