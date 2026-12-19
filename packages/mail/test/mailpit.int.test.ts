import { describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { mailerFromEnv, verifyEmail } from '../src/index.ts'

// Real delivery into the local Mailpit sink (pnpm infra:up), read back through its API.
const API = process.env.MAILPIT_API ?? 'http://127.0.0.1:8025/api/v1'

describe('development mail', () => {
  it('lands in Mailpit with subject, tag header and link', async () => {
    const to = `test-${randomBytes(3).toString('hex')}@zenith.example`
    const link = `http://localhost:3100/verify?token=${randomBytes(8).toString('hex')}`
    const m = mailerFromEnv({ NODE_ENV: 'development', MAIL_FROM: 'Huddle <no-reply@mail.getpier.dev>', SMTP_URL: 'smtp://127.0.0.1:1025' })
    await m.send(verifyEmail(to, link, { org: 'Zenith School of AI' }))
    let found: { ID: string; Subject: string } | undefined
    for (let i = 0; i < 20 && !found; i++) {
      const list = await fetch(`${API}/search?query=${encodeURIComponent('to:' + to)}`).then((r) => r.json()) as { messages: { ID: string; Subject: string }[] }
      found = list.messages[0]
      if (!found) await new Promise((r) => setTimeout(r, 150))
    }
    expect(found?.Subject).toBe('Confirm your email for Huddle')
    const full = await fetch(`${API}/message/${found!.ID}`).then((r) => r.json()) as { Text: string; HTML: string }
    expect(full.Text).toContain(link)
    const headers = await fetch(`${API}/message/${found!.ID}/headers`).then((r) => r.json()) as Record<string, string[]>
    expect(headers['X-Huddle-Mail']).toEqual(['verify-email'])
    await fetch(`${API}/messages`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ IDs: [found!.ID] }) })
  })
})
