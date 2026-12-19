/**
 * Huddle documents. IDs are strings (ObjectId hex or UUID) so the model stays driver-agnostic.
 * Rules the model encodes:
 *  - an identity (provider + subject) belongs to exactly one user; accounts are never merged automatically
 *  - a user has at most one membership per workspace; role lives on the membership, never on the client
 *  - secrets (passwords, tokens) are stored only as hashes
 */

export type Id = string

export const ROLES = ['owner', 'admin', 'staff', 'student', 'guest'] as const
export type Role = (typeof ROLES)[number]

export type MembershipStatus = 'active' | 'suspended' | 'removed'

export interface Workspace {
  _id: Id
  slug: string // e.g. "zenith"
  name: string
  /** sign-ups from these email domains may join without an invitation (owner decision; empty = invite only) */
  allowedDomains: string[]
  createdAt: Date
}

export interface User {
  _id: Id
  /** lower-cased, trimmed; unique */
  email: string
  emailVerifiedAt: Date | null
  /** what people see; chosen in onboarding */
  preferredName: string | null
  /** Argon2id PHC string; null for OAuth-only accounts */
  passwordHash: string | null
  createdAt: Date
  updatedAt: Date
  /** bumps on password change or suspension; sessions created before it are invalid */
  sessionEpoch: number
}

export type IdentityProvider = 'password' | 'email-link' | 'google' | 'dev'

export interface Identity {
  _id: Id
  userId: Id
  provider: IdentityProvider
  /** provider's stable subject (Google `sub`); for password, the user id */
  subject: string
  /** email the provider asserted at link time, for audit only */
  email: string | null
  createdAt: Date
}

export interface Membership {
  _id: Id
  workspaceId: Id
  userId: Id
  role: Role
  status: MembershipStatus
  suspendedAt: Date | null
  suspendedReason: string | null
  createdAt: Date
}

export interface Invitation {
  _id: Id
  workspaceId: Id
  email: string
  role: Exclude<Role, 'owner'>
  /** SHA-256 of the token; the token itself is only ever in the invitation email */
  tokenHash: string
  invitedBy: Id
  expiresAt: Date
  acceptedAt: Date | null
  revokedAt: Date | null
  createdAt: Date
}

export interface Session {
  _id: Id
  userId: Id
  /** SHA-256 of the cookie value */
  tokenHash: string
  /** must equal User.sessionEpoch to be valid */
  epoch: number
  createdAt: Date
  lastSeenAt: Date
  expiresAt: Date
  revokedAt: Date | null
  userAgent: string | null
}

export type TokenPurpose = 'verify-email' | 'reset-password' | 'sign-in'

export interface OneTimeToken {
  _id: Id
  userId: Id
  purpose: TokenPurpose
  tokenHash: string
  expiresAt: Date
  usedAt: Date | null
  createdAt: Date
}

export interface AvatarConfig {
  _id: Id
  userId: Id
  /** generator version the appearance was validated against (packages/avatar generator.v2) */
  generator: string
  /** validated appearance choices; shape owned by the avatar package */
  appearance: Record<string, string | number>
  /** index into the pre-rendered roster when the person picked a preset */
  presetIndex: number | null
  updatedAt: Date
}

export interface AuditEvent {
  _id: Id
  workspaceId: Id | null
  actorId: Id | null
  action: string // e.g. "membership.suspend"
  targetId: Id | null
  at: Date
  /** no secrets, no message bodies */
  detail: Record<string, string | number | boolean | null>
}

export const COLLECTIONS = {
  workspaces: 'workspaces',
  users: 'users',
  identities: 'identities',
  memberships: 'memberships',
  invitations: 'invitations',
  sessions: 'sessions',
  tokens: 'one_time_tokens',
  avatars: 'avatar_configs',
  audit: 'audit_events',
} as const
export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS]
