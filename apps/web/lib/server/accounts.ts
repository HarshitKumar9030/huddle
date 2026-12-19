import { createHash } from 'node:crypto'
import { domainAllowed, normalizeEmail, MemoryCounter } from '@huddle/auth'
import { connect, migrate, repos, type Repos } from '@huddle/data/mongo'
import type { Role as DataRole, User } from '@huddle/data'
import type { Role } from '@huddle/protocol'
import { AVATARS } from '@/lib/dev-identity'
import type { AccountIdentity } from '@/lib/identity'

/**
 * Accounts: email-link sign-in over the shared data package. Everything here runs on the server.
 * Production refuses to start sign-in without its settings (fail closed).
 */

export const SESSION_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-huddle_session' : 'huddle_session'
export const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 60 * 24 * 14,
}

const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)

export interface AccountConfig {
  uri: string
  slug: string
  org: string
  publicUrl: string
  allowedDomains: string[]
  owners: string[]
}

/** null when accounts are not configured; production then shows a closed door. */
export function accountConfig(env: NodeJS.ProcessEnv = process.env): AccountConfig | null {
  const uri = env.MONGODB_URI
  const publicUrl = env.HUDDLE_PUBLIC_URL
  if (!uri || !publicUrl) return null
  if (env.NODE_ENV === 'production' && !publicUrl.startsWith('https://')) return null
  return {
    uri,
    publicUrl: publicUrl.replace(/\/+$/, ''),
    slug: env.HUDDLE_WORKSPACE_SLUG || 'zenith',
    org: env.NEXT_PUBLIC_HUDDLE_ORG_NAME || 'Zenith School of AI',
    allowedDomains: list(env.HUDDLE_ALLOWED_DOMAINS),
    owners: list(env.HUDDLE_OWNER_EMAILS).map(normalizeEmail),
  }
}

// one connection per server process, kept across hot reloads in development. Only the connection is
// cached; the repositories over it are cheap and rebuilt, so code changes apply without a restart.
const g = globalThis as unknown as { __huddleStore?: Promise<{ db: import('mongodb').Db; workspaceId: string }> }

export async function db(cfg: AccountConfig): Promise<{ r: Repos; workspaceId: string }> {
  g.__huddleStore ??= (async () => {
    const store = await connect(cfg.uri)
    await migrate(store.db)
    const w = await repos(store.db).ensureWorkspace(cfg.slug, cfg.org, cfg.allowedDomains)
    return { db: store.db, workspaceId: w._id }
  })().catch((e) => { g.__huddleStore = undefined; throw e })
  const { db: d, workspaceId } = await g.__huddleStore
  return { r: repos(d), workspaceId }
}

/** Single server process: an in-memory limiter is enough (see docs/deploy-vm.md). */
export const limiter = new MemoryCounter()

/** May this email get a sign-in link? Owners, open invitations, allowed domains and existing members. */
export async function admissible(cfg: AccountConfig, email: string): Promise<boolean> {
  if (cfg.owners.includes(email) || domainAllowed(email, cfg.allowedDomains)) return true
  const { r, workspaceId } = await db(cfg)
  if (await r.openInvite(workspaceId, email)) return true
  const u = await r.userByEmail(email)
  const m = u && (await r.membership(workspaceId, u._id))
  return m?.status === 'active'
}

/** Workspace roles map onto the three roles the campus knows. */
export function campusRole(role: DataRole): Role {
  return role === 'owner' || role === 'admin' ? 'admin' : role === 'staff' ? 'moderator' : 'member'
}

/** A starting name from the email's local part: "ada.lovelace" becomes "Ada Lovelace". */
export function nameFromEmail(email: string): string {
  const local = email.split('@')[0]!.replace(/[^a-z0-9]+/gi, ' ').trim()
  const name = local.split(' ').filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ').slice(0, 32)
  return name.length >= 2 ? name : 'New member'
}

function defaultAvatar(userId: string) {
  return createHash('sha256').update(userId).digest().readUInt16BE(0) % AVATARS
}

export async function accountIdentity(cfg: AccountConfig, user: User): Promise<AccountIdentity | null> {
  const { r, workspaceId } = await db(cfg)
  const m = await r.membership(workspaceId, user._id)
  if (!m || m.status !== 'active') return null
  const av = await r.avatarFor(user._id)
  return {
    kind: 'account',
    id: `u:${user._id}`,
    displayName: user.preferredName ?? nameFromEmail(user.email),
    avatarIndex: av?.presetIndex ?? defaultAvatar(user._id),
    role: campusRole(m.role),
    label: user.email,
  }
}
