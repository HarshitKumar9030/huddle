import { redirect } from 'next/navigation'
import { devIdentityAvailable } from '@/lib/dev-identity'
import { currentAccount } from '@/lib/server/entry'
import WorldClient from '@/components/world/WorldClient'

export const dynamic = 'force-dynamic'

export default async function CampusPage() {
  // production: only signed-in accounts enter; development also allows the labelled guest
  if (!devIdentityAvailable() && !(await currentAccount().catch(() => null))) redirect('/signin')
  return <WorldClient />
}
