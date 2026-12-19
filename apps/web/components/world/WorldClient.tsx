'use client'
import dynamic from 'next/dynamic'
import type { DevIdentity } from '@/lib/dev-identity'

const World = dynamic(() => import('./World'), {
  ssr: false,
  loading: () => (
    <div className="state" style={{ position: 'fixed' }}>
      <div className="state-card">
        <h1>Opening the gate…</h1>
        <div className="progress"><div style={{ transform: 'scaleX(0.05)' }} /></div>
      </div>
    </div>
  ),
})

export default function WorldClient({ identity }: { identity: DevIdentity }) {
  return <World identity={identity} />
}
