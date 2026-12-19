/** Email handling: one canonical form for uniqueness, conservative validity, explicit domain allow-list. */
export function normalizeEmail(raw: string): string {
  return raw.normalize('NFKC').trim().toLowerCase()
}

const SHAPE = /^[^\s@"<>()[\]\\,;:]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/

export function isEmail(raw: string): boolean {
  const e = normalizeEmail(raw)
  return e.length <= 254 && SHAPE.test(e)
}

export function emailDomain(email: string): string {
  return normalizeEmail(email).split('@')[1] ?? ''
}

/** Exact domain or a subdomain of it ("student.zenith.example" matches "zenith.example"). Empty list allows none. */
export function domainAllowed(email: string, allowed: readonly string[]): boolean {
  const d = emailDomain(email)
  return allowed.some((a) => {
    const x = a.toLowerCase().replace(/^@/, '')
    return d === x || d.endsWith('.' + x)
  })
}
