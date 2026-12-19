import { hash, verify } from '@node-rs/argon2'

/**
 * Passwords: length over composition (NIST SP 800-63B). 12–128 characters, any characters,
 * not a well-known password and not the email's local part. Hashed with Argon2id
 * at OWASP's baseline (19 MiB, t=2, p=1).
 */
export const PASSWORD_MIN = 12
export const PASSWORD_MAX = 128
// algorithm 2 = Argon2id (the package's const enum can't be imported under verbatimModuleSyntax)
export const ARGON2 = { algorithm: 2 as const, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const

// a short deny list of the most common passwords that pass the length rule
const COMMON = new Set([
  'password1234', 'passwordpassword', '123456789012', '1234567890123', 'qwertyuiopas', 'qwerty123456',
  'iloveyou1234', 'letmein12345', 'administrator', 'welcome12345', 'zenithschool', 'zenithschoolofai',
  'huddlehuddle', 'abcdefghijkl', '111111111111', '000000000000', 'password123!', 'changeme1234',
])

export type PasswordCheck = { ok: true } | { ok: false; reason: string }

export function checkPassword(pw: string, email?: string): PasswordCheck {
  const chars = [...pw.normalize('NFKC')].length
  if (chars < PASSWORD_MIN) return { ok: false, reason: `Use at least ${PASSWORD_MIN} characters. A short phrase works well.` }
  if (chars > PASSWORD_MAX) return { ok: false, reason: `Use at most ${PASSWORD_MAX} characters.` }
  const lower = pw.toLowerCase()
  if (COMMON.has(lower) || /^(.)\1+$/.test(pw)) return { ok: false, reason: 'That password is too easy to guess. Try a few unrelated words.' }
  const local = email?.split('@')[0]?.toLowerCase()
  if (local && local.length >= 4 && lower.includes(local)) return { ok: false, reason: 'Don’t include your email name in the password.' }
  return { ok: true }
}

export async function hashPassword(pw: string): Promise<string> {
  return hash(pw.normalize('NFKC'), ARGON2)
}

/** Constant-time verify. A null hash (OAuth-only account) always fails, after equal work. */
export async function verifyPassword(stored: string | null, pw: string): Promise<boolean> {
  if (!stored) {
    await hash(pw.normalize('NFKC'), ARGON2) // spend the same time so absence is not observable
    return false
  }
  try {
    return await verify(stored, pw.normalize('NFKC'))
  } catch {
    return false
  }
}

/** True when a stored hash uses weaker parameters than today's and should be replaced at next sign-in. */
export function needsRehash(stored: string): boolean {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(stored)
  if (!m) return true
  return Number(m[1]) < ARGON2.memoryCost || Number(m[2]) < ARGON2.timeCost
}
