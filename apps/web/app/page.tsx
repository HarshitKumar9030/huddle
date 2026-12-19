import fs from 'node:fs'
import path from 'node:path'
import { devIdentityAvailable } from '@/lib/dev-identity'
import { ArrivalHero, type ArrivalStats } from '@/components/arrival/ArrivalHero'

function campus(): { version: string; stats: ArrivalStats } | null {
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
  return <ArrivalHero dev={devIdentityAvailable()} version={c?.version ?? null} stats={c?.stats ?? null} />
}
