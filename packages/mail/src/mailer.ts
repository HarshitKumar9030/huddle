import nodemailer from 'nodemailer'

/**
 * Outbound email. Two adapters:
 *  - cloudflare: Cloudflare Email Sending REST API, the only adapter allowed in production.
 *    Sender must be on the onboarded domain (mail.getpier.dev).
 *  - smtp: development sink (Mailpit). Refused in production.
 * The token is server-side only and never logged.
 */
export interface MailMessage {
  to: string
  subject: string
  text: string
  html: string
  /** what kind of mail this is, e.g. "verify-email"; sent as a header for filtering, never contains secrets */
  tag: string
}
export interface SendResult { id: string; provider: 'cloudflare' | 'smtp' }
export interface Mailer { readonly provider: 'cloudflare' | 'smtp'; readonly from: string; send(m: MailMessage): Promise<SendResult> }

export type MailErrorCode = 'misconfigured' | 'rejected' | 'unauthorized' | 'throttled' | 'unavailable' | 'suppressed'
export class MailError extends Error {
  code: MailErrorCode
  /** safe to retry later (throttled, not ready, provider 5xx) */
  retryable: boolean
  constructor(code: MailErrorCode, message: string, retryable = false) { super(message); this.code = code; this.retryable = retryable }
}

// ---------- Cloudflare ----------
// https://developers.cloudflare.com/email-service/api/send-emails/rest-api/
const CF_API = 'https://api.cloudflare.com/client/v4/accounts'

interface CfResponse {
  success: boolean
  errors: { code: number; message: string }[]
  result: { message_id: string; delivered?: string[]; queued?: string[]; permanent_bounces?: string[]; suppressed_recipients?: string[] } | null
}

export function cloudflareMailer(opts: { accountId: string; token: string; from: string; fetch?: typeof fetch }): Mailer {
  const f = opts.fetch ?? fetch
  const url = `${CF_API}/${encodeURIComponent(opts.accountId)}/email/sending/send`
  return {
    provider: 'cloudflare',
    from: opts.from,
    async send(m) {
      let res: Response
      try {
        res = await f(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opts.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: opts.from, to: m.to, subject: m.subject, text: m.text, html: m.html, headers: { 'X-Huddle-Mail': m.tag } }),
          signal: AbortSignal.timeout(10_000),
        })
      } catch {
        throw new MailError('unavailable', 'Could not reach the email provider.', true)
      }
      const body = (await res.json().catch(() => null)) as CfResponse | null
      if (res.ok && body?.success && body.result) {
        if (body.result.suppressed_recipients?.length || body.result.permanent_bounces?.length)
          throw new MailError('suppressed', 'That address cannot receive email from us right now.')
        return { id: body.result.message_id, provider: 'cloudflare' }
      }
      const code = body?.errors?.[0]?.code
      // error codes per the REST API docs; messages here are ours and never echo the token
      if (res.status === 401 || code === 10101) throw new MailError('unauthorized', 'Email provider rejected our credentials.')
      if (code === 10102 || code === 10105 || code === 10204 || code === 10208)
        throw new MailError('misconfigured', `Email sending is not set up for this account or domain (provider code ${code}).`)
      if (code === 10205) throw new MailError('suppressed', 'That address cannot receive email from us right now.')
      if (res.status === 429 || code === 10004) throw new MailError('throttled', 'Too many emails right now. Try again shortly.', true)
      if (res.status === 409 || code === 10206 || res.status >= 500) throw new MailError('unavailable', 'The email provider is not ready. Try again shortly.', true)
      throw new MailError('rejected', `The email provider rejected the message (provider code ${code ?? res.status}).`)
    },
  }
}

// ---------- SMTP (development sink) ----------
export function smtpMailer(opts: { url: string; from: string }): Mailer {
  const transport = nodemailer.createTransport(opts.url)
  return {
    provider: 'smtp',
    from: opts.from,
    async send(m) {
      try {
        const info = await transport.sendMail({ from: opts.from, to: m.to, subject: m.subject, text: m.text, html: m.html, headers: { 'X-Huddle-Mail': m.tag } })
        return { id: info.messageId, provider: 'smtp' }
      } catch {
        throw new MailError('unavailable', 'The local mail sink is not running. Start it with pnpm infra:up.', true)
      }
    },
  }
}

// ---------- selection: fail closed ----------
export const PRODUCTION_SENDER_DOMAIN = 'mail.getpier.dev'

function senderDomain(from: string) {
  const m = /<([^>]+)>\s*$/.exec(from)
  return (m ? m[1]! : from).trim().split('@')[1]?.toLowerCase() ?? ''
}

export function mailerFromEnv(env: Record<string, string | undefined> = process.env): Mailer {
  const production = env.NODE_ENV === 'production'
  const provider = env.MAIL_PROVIDER ?? (production ? '' : 'smtp')
  const from = env.MAIL_FROM ?? ''
  if (!from) throw new MailError('misconfigured', 'MAIL_FROM is not set.')

  if (provider === 'cloudflare') {
    const accountId = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_EMAIL_API_TOKEN
    if (!accountId || !token) throw new MailError('misconfigured', 'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN must be set for Cloudflare email.')
    const allowed = (env.MAIL_SENDER_DOMAIN ?? PRODUCTION_SENDER_DOMAIN).toLowerCase()
    if (senderDomain(from) !== allowed) throw new MailError('misconfigured', `MAIL_FROM must be an address on ${allowed}.`)
    return cloudflareMailer({ accountId, token, from })
  }
  if (provider === 'smtp') {
    if (production) throw new MailError('misconfigured', 'The SMTP development sink cannot be used in production. Set MAIL_PROVIDER=cloudflare.')
    return smtpMailer({ url: env.SMTP_URL ?? 'smtp://127.0.0.1:1025', from })
  }
  throw new MailError('misconfigured', production ? 'MAIL_PROVIDER=cloudflare is required in production.' : `Unknown MAIL_PROVIDER "${provider}".`)
}
