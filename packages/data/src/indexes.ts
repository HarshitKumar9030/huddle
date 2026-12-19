import { COLLECTIONS, type CollectionName } from './model.ts'

/** Index specs applied by the migration runner. Driver-agnostic shape mirroring MongoDB createIndex. */
export interface IndexSpec {
  collection: CollectionName
  key: Record<string, 1 | -1>
  name: string
  unique?: boolean
  /** TTL: documents expire this many seconds after the date in the (single) key field */
  expireAfterSeconds?: number
  partialFilterExpression?: Record<string, unknown>
}

const C = COLLECTIONS
export const INDEXES: IndexSpec[] = [
  { collection: C.workspaces, key: { slug: 1 }, name: 'slug_unique', unique: true },

  { collection: C.users, key: { email: 1 }, name: 'email_unique', unique: true },

  // one identity per provider subject: no silent account merge across users
  { collection: C.identities, key: { provider: 1, subject: 1 }, name: 'provider_subject_unique', unique: true },
  { collection: C.identities, key: { userId: 1 }, name: 'by_user' },

  // one membership per user per workspace
  { collection: C.memberships, key: { workspaceId: 1, userId: 1 }, name: 'workspace_user_unique', unique: true },
  { collection: C.memberships, key: { userId: 1 }, name: 'by_user' },
  { collection: C.memberships, key: { workspaceId: 1, role: 1 }, name: 'by_workspace_role' },

  { collection: C.invitations, key: { tokenHash: 1 }, name: 'token_unique', unique: true },
  // at most one open invitation per email per workspace
  {
    collection: C.invitations, key: { workspaceId: 1, email: 1 }, name: 'open_invite_unique', unique: true,
    partialFilterExpression: { acceptedAt: null, revokedAt: null },
  },
  { collection: C.invitations, key: { expiresAt: 1 }, name: 'expire', expireAfterSeconds: 60 * 60 * 24 * 30 },

  { collection: C.sessions, key: { tokenHash: 1 }, name: 'token_unique', unique: true },
  { collection: C.sessions, key: { userId: 1 }, name: 'by_user' },
  { collection: C.sessions, key: { expiresAt: 1 }, name: 'expire', expireAfterSeconds: 0 },

  { collection: C.tokens, key: { tokenHash: 1 }, name: 'token_unique', unique: true },
  { collection: C.tokens, key: { expiresAt: 1 }, name: 'expire', expireAfterSeconds: 60 * 60 * 24 },

  { collection: C.avatars, key: { userId: 1 }, name: 'user_unique', unique: true },

  { collection: C.audit, key: { workspaceId: 1, at: -1 }, name: 'by_workspace_time' },
]
