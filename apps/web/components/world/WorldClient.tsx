'use client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import type { Identity } from '@/lib/identity'

const loading = (
  <div className="state" style={{ position: 'fixed' }}>
    <div className="state-card">
      <h1>Opening the gate…</h1>
      <div className="progress"><div style={{ transform: 'scaleX(0.05)' }} /></div>
    </div>
  </div>
)

const World = dynamic(() => import('./World'), { ssr: false, loading: () => loading })

export interface Entry { identity: Identity; ticket: string; url: string }

/** Ask the web server who we are (a signed ticket), then open the world. */
export default function WorldClient() {
  const [entry, setEntry] = useState<Entry | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    fetch('/api/world/ticket', { cache: 'no-store' })
      .then(async (r) => { if (r.status === 401) { window.location.replace('/signin'); return new Promise<Entry>(() => {}) }
        if (!r.ok) throw new Error( `The campus could not be opened (${r.status}).`); return r.json() as Promise<Entry> })
      .then((e) => { if (alive) setEntry(e) })
      .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : 'The campus could not be opened.') })
    return () => { alive = false }
  }, [])
  if (error) return (
    <div className="state" style={{ position: 'fixed' }}><div className="state-card"><h1>Can’t open the campus</h1><p>{error}</p></div></div>
  )
  if (!entry) return loading
  return <World entry={entry} />
}
