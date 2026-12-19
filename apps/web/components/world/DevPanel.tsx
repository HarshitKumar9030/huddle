'use client'
import { useEffect, useState } from 'react'
import type { CampusEngine } from '@/lib/engine/engine'
import type { Store, WorldUI } from '@/lib/store'

/** F-key developer overlay. The world layer draws feet, collision and cells; this lists the numbers. */
export function DevPanel({ engine, store }: { engine: CampusEngine; store: Store<WorldUI> }) {
  const [, force] = useState(0)
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [])
  const s = engine.snapshot()
  const ui = store.get()
  const cell = engine.map.cell
  return (
    <aside className="hud devpanel mono" aria-label="Developer overlay" data-testid="devpanel">
      <h2>Developer overlay · F</h2>
      <dl>
        <dt>feet</dt><dd>{s.x.toFixed(1)}, {s.y.toFixed(1)}</dd>
        <dt>cell ({cell}px)</dt><dd>{Math.floor(s.x / cell)}, {Math.floor(s.y / cell)}</dd>
        <dt>interest cell</dt><dd>{Math.floor(s.x / 256)}, {Math.floor(s.y / 256)}</dd>
        <dt>zone</dt><dd>{s.zone}</dd>
        <dt>room</dt><dd>{s.room ?? '—'}</dd>
        <dt>facing</dt><dd>{s.facing}{s.moving ? ' · moving' : ''}</dd>
        <dt>seat</dt><dd>{s.sitting ?? '—'}</dd>
        <dt>foot fits</dt><dd>{String(s.fits)}</dd>
        <dt>latency</dt><dd>local only · no server</dd>
        <dt>rooms occupied</dt><dd>{s.room ? 1 : 0} of {engine.map.manifest.rooms.length}</dd>
        <dt>fps</dt><dd>{engine.fps.toFixed(0)}</dd>
        <dt>zoom</dt><dd>{ui.zoom}×</dd>
        <dt>map</dt><dd style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{ui.mapVersion}</dd>
      </dl>
    </aside>
  )
}
