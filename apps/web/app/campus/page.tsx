import { getDevIdentity } from '@/lib/dev-identity'
import WorldClient from '@/components/world/WorldClient'

export const dynamic = 'force-dynamic'

export default function CampusPage() {
  const identity = getDevIdentity()
  if (!identity) {
    // Fail closed: production has no sign-in yet (Milestone 2), so nobody enters.
    return (
      <main className="state" style={{ position: 'fixed' }}>
        <div className="state-card">
          <h1>Sign in to enter the campus</h1>
          <p>Accounts and invitations are not set up on this deployment yet. Ask a Huddle administrator for access.</p>
        </div>
      </main>
    )
  }
  return <WorldClient identity={identity} />
}
