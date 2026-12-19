'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Search } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { DIST, DUR, EASE } from '@huddle/ui/motion'
import { Select } from '@/components/Select'
import type { Role } from '@huddle/data'

type Row = { userId: string; email: string; name: string | null; role: Role; status: 'active' | 'suspended' | 'removed'; joinedAt: string; lastSeenAt: string | null; sessions: number }
export interface OpsData {
  org: string
  me: { userId: string; role: Role }
  stats: { members: number; byRole: Partial<Record<Role, number>>; suspended: number; invites: number; signIns7: number; joins7: number; active1: number; active7: number; daily: { day: string; n: number }[] }
  members: Row[]
  invites: { id: string; email: string; role: Role; invitedBy: string; expiresAt: string }[]
  audit: { id: string; action: string; actor: string; target: string | null; at: string; detail: Record<string, string | number | boolean | null> }[]
}

const RANK: Record<Role, number> = { guest: 0, student: 1, staff: 2, admin: 3, owner: 4 }
const ROLE_NAME: Record<Role, string> = { owner: 'Owner', admin: 'Admin', staff: 'Staff', student: 'Student', guest: 'Guest' }
const ROLE_ORDER: Role[] = ['owner', 'admin', 'staff', 'student', 'guest']
const ACTION: Record<string, string> = {
  'session.start': 'signed in',
  'membership.join': 'joined',
  'membership.setRole': 'changed a role',
  'membership.suspend': 'suspended',
  'membership.reinstate': 'let back in',
  'invitation.create': 'sent an invitation',
  'invitation.revoke': 'withdrew an invitation',
}

const rel = (iso: string | null) => {
  if (!iso) return 'Never'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`
  return new Date(iso).toLocaleDateString()
}

export function OpsPanel({ data }: { data: OpsData }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string; at: number } | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const reduce = useReducedMotion()
  // a success note clears itself; an error stays until the next action
  useEffect(() => {
    if (notice?.kind !== 'ok') return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])
  // the second press must come soon after the first
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(null), 4000)
    return () => clearTimeout(t)
  }, [armed])
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Role | 'all' | 'suspended'>('all')
  const owner = data.me.role === 'owner'
  const canTouch = (m: Row) => m.userId !== data.me.userId && (owner || RANK[m.role] < RANK[data.me.role])
  const grantable = ROLE_ORDER.filter((r) => owner || RANK[r] < RANK[data.me.role])

  async function send(url: string, body: unknown, done: string) {
    setNotice(null)
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const j = (await r.json().catch(() => ({}))) as { reason?: string; warning?: string }
    if (!r.ok) { setNotice({ kind: 'error', text: j.reason ?? 'That didn’t work.', at: Date.now() }); return false }
    setNotice({ kind: j.warning ? 'error' : 'ok', text: j.warning ?? done, at: Date.now() })
    start(() => router.refresh())
    return true
  }

  const people = useMemo(() => {
    const t = q.trim().toLowerCase()
    return data.members.filter((m) =>
      (filter === 'all' || (filter === 'suspended' ? m.status === 'suspended' : m.role === filter)) &&
      (!t || m.email.includes(t) || (m.name ?? '').toLowerCase().includes(t)))
  }, [data.members, q, filter])

  const max = Math.max(1, ...data.stats.daily.map((d) => d.n))
  const days = useMemo(() => {
    const byDay = new Map(data.stats.daily.map((d) => [d.day, d.n]))
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10)
      return { day: d, n: byDay.get(d) ?? 0 }
    })
  }, [data.stats.daily])

  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('student')

  return (
    <main className="ops" data-testid="ops" aria-busy={pending || undefined}>
      <header className="ops-head">
        <Link href="/campus" className="btn btn-ghost ops-back"><ArrowLeft size={18} aria-hidden="true" /> Campus</Link>
        <h1>{data.org}</h1>
        <p>Signed in as {ROLE_NAME[data.me.role].toLowerCase()}. Changes apply the next time someone enters the campus.</p>
      </header>

      <div aria-live="polite" className="ops-notice-slot">
        <AnimatePresence>
          {notice && (
            <motion.p
              key={notice.at}
              className="ops-notice"
              data-kind={notice.kind}
              role={notice.kind === 'error' ? 'alert' : 'status'}
              data-testid="ops-notice"
              initial={{ opacity: 0, y: reduce ? 0 : -DIST.base }}
              animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
              exit={{ opacity: 0, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
            >
              {notice.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <section className="ops-stats" aria-label="Statistics">
        <Stat lead n={data.stats.members} label="Members" sub={ROLE_ORDER.filter((r) => data.stats.byRole[r]).map((r) => `${data.stats.byRole[r]} ${ROLE_NAME[r].toLowerCase()}`).join(' · ')} />
        <Stat n={data.stats.active1} label="Active today" />
        <Stat n={data.stats.active7} label="Active this week" />
        <Stat n={data.stats.signIns7} label="Sign-ins, 7 days" />
        <Stat n={data.stats.joins7} label="New, 7 days" />
        <Stat n={data.stats.invites} label="Open invitations" sub={data.stats.suspended ? `${data.stats.suspended} suspended` : undefined} />
      </section>

      <section className="ops-card" aria-labelledby="ops-chart">
        <h2 id="ops-chart">Sign-ins, last 14 days</h2>
        <ol className="ops-bars">
          {days.map((d, i) => (
            <li key={d.day} title={`${d.day}: ${d.n}`}>
              <i className="ops-track" aria-hidden="true">
                {/* a full-height bar slid down, so its rounded top keeps its shape */}
                <motion.span
                  initial={reduce ? false : { y: '100%' }}
                  animate={{ y: `${(1 - d.n / max) * 100}%`, transition: { duration: DUR.panel, ease: EASE.smoothOut, delay: reduce ? 0 : i * 0.02 } }}
                />
              </i>
              <small>{new Date(`${d.day}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'narrow' })}</small>
              <b className="sr-only">{d.day}: {d.n}</b>
            </li>
          ))}
        </ol>
      </section>

      <div className="ops-grid">
        <section className="ops-card" aria-labelledby="ops-people">
          <div className="ops-row-head">
            <h2 id="ops-people">People <span>{people.length}</span></h2>
            <label className="ops-search"><Search size={16} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" aria-label="Search people" /></label>
          </div>
          <div className="ops-filter" role="radiogroup" aria-label="Filter">
            {(['all', ...ROLE_ORDER, 'suspended'] as const).map((f) => (
              <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : f === 'suspended' ? 'Suspended' : ROLE_NAME[f]}</button>
            ))}
          </div>
          <ul className="ops-people">
            {people.map((m) => (
              <li key={m.userId} data-testid="ops-person" data-status={m.status}>
                <div className="ops-who">
                  <b>{m.name ?? m.email.split('@')[0]}{m.userId === data.me.userId && <em> (you)</em>}</b>
                  <span>{m.email}</span>
                  <small>Joined {rel(m.joinedAt)} · last visit {rel(m.lastSeenAt)}{m.sessions ? ` · ${m.sessions} signed-in ${m.sessions === 1 ? 'device' : 'devices'}` : ''}{m.status === 'suspended' ? ' · suspended' : ''}</small>
                </div>
                {canTouch(m) ? (
                  <div className="ops-actions">
                    <Select
                      size="sm"
                      label={`Role for ${m.email}`}
                      value={m.role}
                      disabled={pending || m.status !== 'active'}
                      options={grantable.concat(grantable.includes(m.role) ? [] : [m.role]).map((r) => ({ value: r, label: ROLE_NAME[r] }))}
                      onChange={(r) => void send('/api/ops/members', { userId: m.userId, action: 'role', role: r }, `${m.email} is now ${ROLE_NAME[r].toLowerCase()}.`)}
                      testId="ops-role"
                    />
                    {m.status === 'suspended'
                      ? <button className="btn" disabled={pending} onClick={() => void send('/api/ops/members', { userId: m.userId, action: 'reinstate' }, `${m.email} can sign in again.`)}>Let back in</button>
                      : <button
                          className="btn ops-danger"
                          data-armed={armed === m.userId || undefined}
                          disabled={pending}
                          title={armed === m.userId ? 'Signs them out everywhere right away' : undefined}
                          onClick={() => {
                            if (armed !== m.userId) { setArmed(m.userId); return }
                            setArmed(null)
                            void send('/api/ops/members', { userId: m.userId, action: 'suspend' }, `${m.email} is suspended and signed out.`)
                          }}
                          data-testid="ops-suspend"
                        >
                          {armed === m.userId ? 'Confirm suspend' : 'Suspend'}
                        </button>}
                  </div>
                ) : <span className="ops-role">{ROLE_NAME[m.role]}</span>}
              </li>
            ))}
            {!people.length && <li className="ops-empty">Nobody matches.</li>}
          </ul>
        </section>

        <div className="ops-side">
          <section className="ops-card" aria-labelledby="ops-invite">
            <h2 id="ops-invite">Invite someone</h2>
            <form className="ops-invite" onSubmit={async (e) => { e.preventDefault(); if (await send('/api/ops/invites', { email, role }, `Invitation sent to ${email.trim()}.`)) setEmail('') }}>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@school.edu" aria-label="Email to invite" data-testid="ops-invite-email" />
              <Select label="Invite as" value={role} onChange={setRole} options={grantable.filter((r) => r !== 'owner').map((r) => ({ value: r, label: ROLE_NAME[r] }))} />
              <button className="btn btn-accent" disabled={pending} data-testid="ops-invite-send">{pending ? 'Sending…' : 'Send invite'}</button>
            </form>
            <ul className="ops-list">
              {data.invites.map((i) => (
                <li key={i.id}>
                  <div><b>{i.email}</b><small>{ROLE_NAME[i.role]} · from {i.invitedBy} · expires {new Date(i.expiresAt).toLocaleDateString()}</small></div>
                  <button className="btn btn-ghost" disabled={pending} onClick={() => void send('/api/ops/invites', { action: 'revoke', id: i.id }, 'Invitation withdrawn.')}>Withdraw</button>
                </li>
              ))}
              {!data.invites.length && <li className="ops-empty">No open invitations.</li>}
            </ul>
          </section>

          <section className="ops-card" aria-labelledby="ops-log">
            <h2 id="ops-log">Activity</h2>
            <ul className="ops-list ops-log">
              {data.audit.map((a) => (
                <li key={a.id}>
                  <div>
                    <span><b>{a.actor}</b> {ACTION[a.action] ?? a.action}{a.target && a.target !== a.actor ? <> · {a.target}</> : null}{a.detail.to ? ` → ${ROLE_NAME[a.detail.to as Role] ?? a.detail.to}` : ''}</span>
                    <small>{rel(a.at)}</small>
                  </div>
                </li>
              ))}
              {!data.audit.length && <li className="ops-empty">Nothing yet.</li>}
            </ul>
          </section>
        </div>
      </div>
    </main>
  )
}

function Stat({ n, label, sub, lead }: { n: number; label: string; sub?: string; lead?: boolean }) {
  return (
    <div className="ops-stat" data-lead={lead || undefined}>
      <b>{n.toLocaleString()}</b>
      <span>{label}</span>
      {sub && <small>{sub}</small>}
    </div>
  )
}
