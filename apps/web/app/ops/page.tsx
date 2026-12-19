import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { OpsPanel, type OpsData } from '@/components/ops/OpsPanel'
import { currentAccount } from '@/lib/server/entry'
import { opsActor } from '@/lib/server/ops'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Ops · Huddle', robots: { index: false } }

export default async function OpsPage() {
  const ops = await opsActor()
  if (!ops) {
    // signed-out people go to sign in; members who aren't admins get a plain 404
    if (!(await currentAccount().catch(() => null))) redirect('/signin')
    notFound()
  }
  const { r, workspaceId, cfg, me } = ops
  const [members, stats, invites, audit] = await Promise.all([r.listMembers(workspaceId), r.stats(workspaceId), r.openInvites(workspaceId), r.recentAudit(workspaceId)])
  const names = new Map(members.map((m) => [m.userId, m.name ?? m.email]))
  const iso = (d: Date | null) => (d ? d.toISOString() : null)
  const data: OpsData = {
    org: cfg.org,
    me: { userId: me.userId, role: me.role },
    stats,
    members: members.map((m) => ({ ...m, joinedAt: iso(m.joinedAt)!, lastSeenAt: iso(m.lastSeenAt) })),
    invites: invites.map((i) => ({ id: i._id, email: i.email, role: i.role, invitedBy: names.get(i.invitedBy) ?? 'Someone', expiresAt: iso(i.expiresAt)! })),
    audit: audit.map((a) => ({ id: a._id, action: a.action, actor: a.actorId ? names.get(a.actorId) ?? 'Someone' : 'System', target: a.targetId ? names.get(a.targetId) ?? null : null, at: iso(a.at)!, detail: a.detail })),
  }
  return <OpsPanel data={data} />
}
