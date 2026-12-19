import { describe, expect, it } from 'vitest'
import {
  checkPassword, hashPassword, verifyPassword, needsRehash,
  newToken, hashToken, safeEqual, tokenUsable,
  normalizeEmail, isEmail, domainAllowed,
  MemoryCounter, hit,
} from '../src/index.ts'

describe('password policy', () => {
  it('prefers length over composition', () => {
    expect(checkPassword('short').ok).toBe(false)
    expect(checkPassword('correct horse battery').ok).toBe(true) // no digits or symbols needed
    expect(checkPassword('x'.repeat(129)).ok).toBe(false)
  })
  it('rejects common and repeated passwords and the email name', () => {
    expect(checkPassword('Password1234').ok).toBe(false)
    expect(checkPassword('aaaaaaaaaaaaaa').ok).toBe(false)
    expect(checkPassword('maya.chen-is-great', 'maya.chen@zenith.example').ok).toBe(false)
  })
  it('counts characters, not bytes', () => {
    expect(checkPassword('ééééééééééé').ok).toBe(false) // 11 chars, 22 bytes
  })
})

describe('argon2id', () => {
  it('hashes with argon2id at the configured cost and verifies', async () => {
    const h = await hashPassword('correct horse battery')
    expect(h).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
    expect(await verifyPassword(h, 'correct horse battery')).toBe(true)
    expect(await verifyPassword(h, 'correct horse battery!')).toBe(false)
    expect(needsRehash(h)).toBe(false)
  })
  it('fails closed for OAuth-only accounts and garbage hashes', async () => {
    expect(await verifyPassword(null, 'anything at all')).toBe(false)
    expect(await verifyPassword('not-a-hash', 'anything at all')).toBe(false)
    expect(needsRehash('$argon2id$v=19$m=4096,t=1,p=1$abc$def')).toBe(true)
  })
  it('normalizes unicode so the same password typed differently still verifies', async () => {
    const h = await hashPassword('caf\u00e9 au lait please')
    expect(await verifyPassword(h, 'cafe\u0301 au lait please')).toBe(true)
  })
})

describe('tokens', () => {
  it('are 256-bit, URL-safe and unique; only the hash is stored', () => {
    const a = newToken(), b = newToken()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(a).not.toBe(b)
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashToken(a)).not.toContain(a)
    expect(safeEqual(hashToken(a), hashToken(a))).toBe(true)
    expect(safeEqual(hashToken(a), hashToken(b))).toBe(false)
  })
  it('are single use and expire', () => {
    const now = new Date('2026-12-19T10:00:00Z')
    const later = new Date('2026-12-19T11:00:00Z')
    expect(tokenUsable({ expiresAt: later, usedAt: null }, now)).toBe(true)
    expect(tokenUsable({ expiresAt: later, usedAt: now }, now)).toBe(false)
    expect(tokenUsable({ expiresAt: now, usedAt: null }, now)).toBe(false)
    expect(tokenUsable({ expiresAt: later, revokedAt: now }, now)).toBe(false)
  })
})

describe('email', () => {
  it('normalizes and validates conservatively', () => {
    expect(normalizeEmail('  Maya.Chen@Zenith.Example ')).toBe('maya.chen@zenith.example')
    expect(isEmail('maya@zenith.example')).toBe(true)
    expect(isEmail('maya@localhost')).toBe(false)
    expect(isEmail('not an email')).toBe(false)
  })
  it('allows exact domains and their subdomains only', () => {
    const allow = ['zenith.example']
    expect(domainAllowed('a@zenith.example', allow)).toBe(true)
    expect(domainAllowed('a@students.zenith.example', allow)).toBe(true)
    expect(domainAllowed('a@evilzenith.example', allow)).toBe(false)
    expect(domainAllowed('a@zenith.example.evil.test', allow)).toBe(false)
    expect(domainAllowed('a@zenith.example', [])).toBe(false)
  })
})

describe('rate limits', () => {
  it('allow up to the limit in a window, then report when to retry', async () => {
    let t = 0
    const store = new MemoryCounter(() => t)
    const limit = { max: 3, windowMs: 1000 }
    for (let i = 0; i < 3; i++) expect((await hit(store, 'k', limit, t)).ok).toBe(true)
    const r = await hit(store, 'k', limit, t)
    expect(r).toEqual({ ok: false, retryAfterMs: 1000 })
    t = 1001
    expect((await hit(store, 'k', limit, t)).ok).toBe(true)
    expect((await hit(store, 'other', limit, t)).ok).toBe(true)
  })
})
