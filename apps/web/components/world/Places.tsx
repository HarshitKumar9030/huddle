'use client'
import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { X } from 'lucide-react'
import { DUR, EASE, DIST, BLUR, STAGGER } from '@huddle/ui/motion'
import type { CampusEngine } from '@/lib/engine/engine'
import { useStore, type Store, type WorldUI } from '@/lib/store'

/**
 * List-based world. Every place is reachable from here with the same routing and
 * access rules as clicking the map, so it doubles as the screen-reader alternative.
 */
export function Places({ engine, store, onClose }: { engine: CampusEngine; store: Store<WorldUI>; onClose: () => void }) {
  const here = useStore(store, (s) => s.roomId ?? s.zoneId)
  const headRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { headRef.current?.focus() }, [])
  const m = engine.map.manifest
  const go = (f: () => void) => { f(); engine.focusCanvas() }
  const cap = (c: number | null) => (c == null ? 'Capacity set by admins' : `Up to ${c} people`)

  return (
    <motion.aside
      className="hud panel"
      aria-labelledby="places-title"
      initial={{ opacity: 0, x: DIST.panel, filter: `blur(${BLUR.swap}px)` }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)', transition: { duration: DUR.panel, ease: EASE.smoothOut } }}
      exit={{ opacity: 0, x: DIST.panel / 2, transition: { duration: DUR.panelClose, ease: EASE.smoothOut } }}
      data-testid="places"
    >
      <div className="panel-head">
        <h2 id="places-title" ref={headRef} tabIndex={-1}>Places</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close places"><X size={18} /></button>
      </div>
      <div className="panel-body">
        <div className="panel-section">Rooms</div>
        {m.rooms.map((r, i) => (
          <motion.div
            key={r.id}
            className="place-row"
            initial={{ opacity: 0, y: DIST.swap }}
            animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut, delay: Math.min(i, 6) * STAGGER } }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.images.thumbnails[r.id]} alt="" />
            <div>
              <div className="place-row-title">
                {r.name}
                {here === r.id && <span className="here-badge">You are here</span>}
              </div>
              <div className="place-row-meta">{r.activity} · {cap(r.capacity)}</div>
            </div>
            <div className="place-row-actions">
              <button className="btn" onClick={() => go(() => engine.walkToRoom(r.id))} aria-label={`Walk to ${r.name}`}>Go</button>
              {r.seatCount > 0 && <button className="btn btn-ghost" onClick={() => go(() => engine.walkToFreeSeat(r.id))} aria-label={`Find a seat in ${r.name}`}>Seat</button>}
            </div>
          </motion.div>
        ))}
        <div className="panel-section">Outdoors</div>
        {m.landmarks.map((l) => (
          <div key={l.id} className="place-row" style={{ gridTemplateColumns: '1fr auto' }}>
            <div>
              <div className="place-row-title">{l.name}{here === l.id && <span className="here-badge">You are here</span>}</div>
              <div className="place-row-meta">Open to everyone</div>
            </div>
            <div className="place-row-actions">
              <button className="btn" onClick={() => go(() => engine.walkToLandmark(l.id))} aria-label={`Walk to ${l.name}`}>Go</button>
            </div>
          </div>
        ))}
      </div>
    </motion.aside>
  )
}
