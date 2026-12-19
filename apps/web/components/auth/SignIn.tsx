'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { DUR, DIST, EASE } from '@huddle/ui/motion'

type Phase = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent'; email: string } | { kind: 'error'; text: string }

/** Ask for a sign-in link. One field, one button; the answer never says whether an address is a member. */
export function SignInForm({ org, ready }: { org: string; ready: boolean }) {
  const [email, setEmail] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (phase.kind === 'sending') return
    setPhase({ kind: 'sending' })
    try {
      const r = await fetch('/api/auth/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) })
      const body = (await r.json().catch(() => ({}))) as { reason?: string }
      setPhase(r.ok ? { kind: 'sent', email: email.trim() } : { kind: 'error', text: body.reason ?? 'Something went wrong. Try again.' })
    } catch {
      setPhase({ kind: 'error', text: 'You seem to be offline. Try again.' })
    }
  }
  return (
    <main className="auth">
      <div className="auth-card">
        <Link href="/" className="auth-home">Huddle</Link>
        <AnimatePresence mode="wait" initial={false}>
          {phase.kind === 'sent' ? (
            <motion.div key="sent" className="auth-body" initial={{ opacity: 0, y: DIST.swap }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}>
              <h1>Check your email</h1>
              <p data-testid="signin-sent">If <strong>{phase.email}</strong> can join {org}, a sign-in link is on its way. It works once and expires in 15 minutes.</p>
              <button type="button" className="btn btn-ghost auth-again" onClick={() => setPhase({ kind: 'idle' })}>Use another email</button>
            </motion.div>
          ) : (
            <motion.form key="form" className="auth-body" onSubmit={submit} exit={{ opacity: 0, transition: { duration: DUR.close, ease: EASE.smoothOut } }}>
              <h1>Sign in to {org}</h1>
              <p>Enter your email and we’ll send you a link. No password to remember.</p>
              {ready ? (
                <>
                  <label className="auth-field">
                    <span>Email</span>
                    <input type="email" required autoComplete="email" inputMode="email" spellCheck={false} value={email} onChange={(e) => { setEmail(e.target.value); if (phase.kind === 'error') setPhase({ kind: 'idle' }) }} placeholder="you@school.edu" data-testid="signin-email" aria-invalid={phase.kind === 'error' || undefined} aria-describedby={phase.kind === 'error' ? 'signin-error' : undefined} />
                  </label>
                  {phase.kind === 'error' && <p className="auth-error" id="signin-error" role="alert">{phase.text}</p>}
                  <button type="submit" className="btn btn-accent auth-submit" disabled={phase.kind === 'sending'} data-testid="signin-submit" data-sfx="tap">
                    {phase.kind === 'sending' ? 'Sending…' : 'Email me a link'}
                  </button>
                </>
              ) : (
                <p className="auth-error" role="status">Sign-in isn’t set up on this server yet. The administrator needs to finish the deployment settings.</p>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </main>
  )
}

/** The page a sign-in link opens. It asks for one click, so mail scanners that open links don't spend them. */
export function ConfirmSignIn({ token, org }: { token: string | null; org: string }) {
  const [state, setState] = useState<{ kind: 'idle' | 'working' } | { kind: 'error'; text: string }>({ kind: 'idle' })
  async function go() {
    setState({ kind: 'working' })
    try {
      const r = await fetch('/api/auth/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
      const body = (await r.json().catch(() => ({}))) as { reason?: string; next?: string }
      if (r.ok) { window.location.replace(body.next ?? '/campus'); return }
      setState({ kind: 'error', text: body.reason ?? 'That didn’t work. Ask for a new link.' })
    } catch {
      setState({ kind: 'error', text: 'You seem to be offline. Try again.' })
    }
  }
  return (
    <main className="auth">
      <div className="auth-card">
        <Link href="/" className="auth-home">Huddle</Link>
        <div className="auth-body">
          <h1>Enter {org}</h1>
          {!token ? (
            <p className="auth-error">This link is incomplete. Copy the whole link from the email, or ask for a new one.</p>
          ) : state.kind === 'error' ? (
            <>
              <p className="auth-error" role="alert" data-testid="confirm-error">{state.text}</p>
              <Link href="/signin" className="btn btn-accent auth-submit">Get a new link</Link>
            </>
          ) : (
            <>
              <p>You’re one click from the campus.</p>
              <button type="button" className="btn btn-accent auth-submit" onClick={go} disabled={state.kind === 'working'} data-testid="confirm-signin" data-sfx="open">
                {state.kind === 'working' ? 'Signing in…' : 'Sign in'}
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
