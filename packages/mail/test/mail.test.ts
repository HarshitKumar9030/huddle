import { describe, expect, it } from 'vitest'
import { cloudflareMailer, mailerFromEnv, MailError, verifyEmail, resetPassword, invitation } from '../src/index.ts'

const FROM = 'Huddle <no-reply@mail.getpier.dev>'
const msg = verifyEmail('maya@zenith.example', 'http://localhost:3100/verify?token=abc', { org: 'Zenith School of AI' })

function mockFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }) as unknown as typeof fetch
  return { f, calls }
}

describe('cloudflare adapter', () => {
  it('posts the documented request and returns the message id', async () => {
    const { f, calls } = mockFetch(200, { success: true, errors: [], messages: [], result: { message_id: '<m1@mail.getpier.dev>', delivered: ['maya@zenith.example'], permanent_bounces: [], queued: [], suppressed_recipients: [] } })
    const m = cloudflareMailer({ accountId: 'acct123', token: 'tok-secret', from: FROM, fetch: f })
    expect(await m.send(msg)).toEqual({ id: '<m1@mail.getpier.dev>', provider: 'cloudflare' })
    expect(calls[0]!.url).toBe('https://api.cloudflare.com/client/v4/accounts/acct123/email/sending/send')
    expect(calls[0]!.init.method).toBe('POST')
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer tok-secret')
    const body = JSON.parse(String(calls[0]!.init.body))
    expect(body).toMatchObject({ from: FROM, to: 'maya@zenith.example', subject: msg.subject, headers: { 'X-Huddle-Mail': 'verify-email' } })
    expect(body.text).toContain('http://localhost:3100/verify?token=abc')
  })
  it.each([
    [401, 10101, 'unauthorized', false],
    [403, 10204, 'misconfigured', false],
    [403, 10208, 'misconfigured', false],
    [400, 10205, 'suppressed', false],
    [429, 10004, 'throttled', true],
    [409, 10206, 'unavailable', true],
    [500, 10002, 'unavailable', true],
    [400, 10001, 'rejected', false],
  ])('maps HTTP %i / code %i to %s', async (status, code, expected, retryable) => {
    const { f } = mockFetch(status, { success: false, errors: [{ code, message: 'x' }], messages: [], result: null })
    const err = await cloudflareMailer({ accountId: 'a', token: 'tok-secret', from: FROM, fetch: f }).send(msg).catch((e) => e)
    expect(err).toBeInstanceOf(MailError)
    expect(err.code).toBe(expected)
    expect(err.retryable).toBe(retryable)
    expect(String(err.message)).not.toContain('tok-secret')
  })
  it('treats a suppressed recipient in a 200 as a failure', async () => {
    const { f } = mockFetch(200, { success: true, errors: [], messages: [], result: { message_id: 'x', suppressed_recipients: ['maya@zenith.example'] } })
    await expect(cloudflareMailer({ accountId: 'a', token: 't', from: FROM, fetch: f }).send(msg)).rejects.toMatchObject({ code: 'suppressed' })
  })
  it('reports a network failure as retryable', async () => {
    const f = (async () => { throw new TypeError('fetch failed') }) as unknown as typeof fetch
    await expect(cloudflareMailer({ accountId: 'a', token: 't', from: FROM, fetch: f }).send(msg)).rejects.toMatchObject({ code: 'unavailable', retryable: true })
  })
})

describe('mailerFromEnv fails closed', () => {
  const cf = { MAIL_PROVIDER: 'cloudflare', MAIL_FROM: FROM, CLOUDFLARE_ACCOUNT_ID: 'a', CLOUDFLARE_EMAIL_API_TOKEN: 't' }
  it('production requires Cloudflare', () => {
    expect(() => mailerFromEnv({ NODE_ENV: 'production', MAIL_FROM: FROM })).toThrow(/cloudflare is required/)
    expect(() => mailerFromEnv({ NODE_ENV: 'production', MAIL_PROVIDER: 'smtp', MAIL_FROM: FROM })).toThrow(/cannot be used in production/)
    expect(mailerFromEnv({ NODE_ENV: 'production', ...cf }).provider).toBe('cloudflare')
  })
  it('production refuses a sender outside mail.getpier.dev and missing credentials', () => {
    expect(() => mailerFromEnv({ NODE_ENV: 'production', ...cf, MAIL_FROM: 'Huddle <no-reply@getpier.dev>' })).toThrow(/mail\.getpier\.dev/)
    expect(() => mailerFromEnv({ NODE_ENV: 'production', ...cf, MAIL_FROM: 'evil@mail.getpier.dev.example.com' })).toThrow(/mail\.getpier\.dev/)
    expect(() => mailerFromEnv({ NODE_ENV: 'production', ...cf, CLOUDFLARE_EMAIL_API_TOKEN: undefined })).toThrow(/must be set/)
  })
  it('development defaults to the Mailpit sink', () => {
    expect(mailerFromEnv({ NODE_ENV: 'development', MAIL_FROM: FROM }).provider).toBe('smtp')
  })
})

describe('templates', () => {
  it('carry the link as text and escape HTML', () => {
    const inv = invitation('a@zenith.example', 'http://localhost:3100/invite?t=1&x=2', { workspace: 'Zenith <School>', inviter: 'Dr. Rao', role: 'student' }, { org: 'Zenith School of AI' })
    expect(inv.text).toContain('http://localhost:3100/invite?t=1&x=2')
    expect(inv.html).toContain('Zenith &lt;School&gt;')
    expect(inv.html).toContain('t=1&amp;x=2')
    expect(inv.html).not.toMatch(/<img/i) // no tracking pixels or remote images
    expect(resetPassword('a@b.example', 'http://x', { org: 'Zenith School of AI' }).subject).toBe('Reset your Huddle password')
  })
})
