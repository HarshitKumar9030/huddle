import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Bearer secrets (session cookies, email links, invitations): 256 random bits, URL-safe.
 * Only the SHA-256 is stored, so a database leak does not leak usable tokens.
 */
export function newToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a), bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

/** Lifetimes. Short for things sent by email; sessions slide but cap absolutely. */
export const TTL = {
  verifyEmail: 24 * 60 * 60 * 1000,
  /** email sign-in links: short, since the link alone signs you in */
  signIn: 15 * 60 * 1000,
  resetPassword: 30 * 60 * 1000,
  invitation: 14 * 24 * 60 * 60 * 1000,
  sessionIdle: 14 * 24 * 60 * 60 * 1000,
  sessionAbsolute: 60 * 24 * 60 * 60 * 1000,
} as const

export function expiresIn(ms: number, now = Date.now()): Date {
  return new Date(now + ms)
}

/** A one-time token is usable only once, before expiry, and only if not revoked. */
export function tokenUsable(t: { expiresAt: Date; usedAt?: Date | null; acceptedAt?: Date | null; revokedAt?: Date | null }, now = new Date()): boolean {
  return !t.usedAt && !t.acceptedAt && !t.revokedAt && t.expiresAt.getTime() > now.getTime()
}
