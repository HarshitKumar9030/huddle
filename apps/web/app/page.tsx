import fs from 'node:fs'
import path from 'node:path'
import { devIdentityAvailable } from '@/lib/dev-identity'
import { accountConfig } from '@/lib/server/accounts'
import { Landing, type LandingStats } from '@/components/landing/Landing'

function campus(): { version: string; stats: LandingStats } | null {
  try {
    const pub = path.join(process.cwd(), 'public')
    const cur = JSON.parse(fs.readFileSync(path.join(pub, 'campus/current.json'), 'utf8')) as { version: string; manifest: string }
    const m = JSON.parse(fs.readFileSync(path.join(pub, cur.manifest), 'utf8')) as { counts: { rooms: number; seats: number }; rooms: { kind: string }[] }
    return { version: cur.version, stats: { rooms: m.counts.rooms, seats: m.counts.seats, pods: m.rooms.filter((r) => r.kind === 'pod').length } }
  } catch {
    return null
  }
}

export default function Home() {
  const c = campus()
  return <Landing dev={devIdentityAvailable() || !!accountConfig()} version={c?.version ?? null} stats={c?.stats ?? null} />
}
