import type { MailMessage } from './mailer.ts'

/**
 * Transactional mail. Plain words, one button, the link also as text, no tracking pixels,
 * no remote images. Paper and ink colours match the app; inline styles only (mail clients).
 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** `org` is the deployment's organisation name, shown in the footer (e.g. "Zenith School of AI"). */
export interface Brand { org: string }

function layout(o: { title: string; lead: string; action: string; url: string; foot: string; org: string }) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(o.title)}</title></head>
<body style="margin:0;background:#f7f3ec;color:#1f1d3d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3ec"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:20px"><tr><td style="padding:32px">
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;letter-spacing:-0.02em">${esc(o.title)}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.55;color:#5d5a78">${esc(o.lead)}</p>
<a href="${esc(o.url)}" style="display:inline-block;background:#2f5bea;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">${esc(o.action)}</a>
<p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#8f8ca6">Or paste this link into your browser:<br><span style="word-break:break-all;color:#5d5a78">${esc(o.url)}</span></p>
<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#8f8ca6">${esc(o.foot)}</p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#8f8ca6">Huddle · ${esc(o.org)}</p>
</td></tr></table></body></html>`
  const text = `${o.title}\n\n${o.lead}\n\n${o.action}: ${o.url}\n\n${o.foot}\n\nHuddle · ${o.org}\n`
  return { html, text }
}

export function verifyEmail(to: string, url: string, brand: Brand): MailMessage {
  const subject = 'Confirm your email for Huddle'
  return { to, subject, tag: 'verify-email', ...layout({
    title: 'Confirm your email', lead: 'Confirm this address to finish setting up your Huddle account. The link works once and expires in 24 hours.',
    action: 'Confirm email', url, org: brand.org, foot: 'If you didn’t sign up for Huddle, you can ignore this email.',
  }) }
}

export function signInLink(to: string, url: string, brand: Brand): MailMessage {
  const subject = `Sign in to Huddle · ${brand.org}`
  return { to, subject, tag: 'sign-in', ...layout({
    title: 'Sign in to Huddle', lead: 'Use this button to sign in on the device where you asked for it. The link works once and expires in 15 minutes.',
    action: 'Sign in', url, org: brand.org, foot: 'If you didn’t ask to sign in, ignore this email. Nobody can get in without this link.',
  }) }
}

export function resetPassword(to: string, url: string, brand: Brand): MailMessage {
  const subject = 'Reset your Huddle password'
  return { to, subject, tag: 'reset-password', ...layout({
    title: 'Reset your password', lead: 'Someone asked to reset the password for this account. The link works once and expires in 30 minutes. Resetting signs you out everywhere else.',
    action: 'Choose a new password', url, org: brand.org, foot: 'If this wasn’t you, ignore this email. Your password stays the same.',
  }) }
}

export function invitation(to: string, url: string, o: { workspace: string; inviter: string; role: string }, brand: Brand): MailMessage {
  const subject = `${o.inviter} invited you to ${o.workspace} on Huddle`
  return { to, subject, tag: 'invitation', ...layout({
    title: `Join ${o.workspace} on Huddle`, lead: `${o.inviter} invited you to join as ${o.role}. Walk around the campus, sit with your group, and talk when you choose to. The invitation expires in 14 days.`,
    action: 'Accept invitation', url, org: brand.org, foot: 'Not expecting this? You can ignore it; nothing happens unless you accept.',
  }) }
}
