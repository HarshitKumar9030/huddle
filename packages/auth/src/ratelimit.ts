/**
 * Fixed-window limiter with an injectable store, so production can back it with Redis
 * (INCR + PEXPIRE) and tests can run in memory. Limits apply per key, e.g. "signin:ip:1.2.3.4"
 * and "signin:email:a@b.c", so one attacker cannot lock out a victim by email alone.
 */
export interface CounterStore {
  /** increment and return the new count; start a window of `windowMs` on first hit */
  incr(key: string, windowMs: number): Promise<{ count: number; resetAt: number }>
}

export class MemoryCounter implements CounterStore {
  private m = new Map<string, { count: number; resetAt: number }>()
  private now: () => number
  constructor(now: () => number = Date.now) { this.now = now }
  async incr(key: string, windowMs: number) {
    const t = this.now()
    const cur = this.m.get(key)
    if (!cur || cur.resetAt <= t) {
      const fresh = { count: 1, resetAt: t + windowMs }
      this.m.set(key, fresh)
      return fresh
    }
    cur.count++
    return cur
  }
}

export interface Limit { max: number; windowMs: number }
export const LIMITS = {
  signInPerIp: { max: 20, windowMs: 10 * 60 * 1000 },
  signInPerEmail: { max: 8, windowMs: 15 * 60 * 1000 },
  signUpPerIp: { max: 5, windowMs: 60 * 60 * 1000 },
  signInLinkPerEmail: { max: 5, windowMs: 15 * 60 * 1000 },
  resetPerEmail: { max: 3, windowMs: 60 * 60 * 1000 },
} as const satisfies Record<string, Limit>

export type LimitResult = { ok: true } | { ok: false; retryAfterMs: number }

export async function hit(store: CounterStore, key: string, limit: Limit, now = Date.now()): Promise<LimitResult> {
  const { count, resetAt } = await store.incr(key, limit.windowMs)
  return count <= limit.max ? { ok: true } : { ok: false, retryAfterMs: Math.max(0, resetAt - now) }
}
