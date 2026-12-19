'use client'
import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { DUR, EASE, SCALE } from '@huddle/ui/motion'

const ROWS: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'Walk (arrow keys too)'],
  [['Click'], 'Walk to a spot · click a chair to sit there'],
  [['E'], 'Sit on the nearest seat or stand up'],
  [['/'], 'Search places and commands (⌘K too)'],
  [['P'], 'Places list'],
  [['C'], 'Recenter on you'],
  [['+', '−'], 'Zoom in and out'],
  [['M'], 'Minimap'],
  [['F'], 'Developer overlay'],
  [['Esc'], 'Close the topmost panel or stop walking'],
]

export function Help({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <>
      <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }} exit={{ opacity: 0, transition: { duration: DUR.close, ease: EASE.smoothOut } }} />
      <motion.div
        className="help"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        initial={{ opacity: 0, scale: SCALE.open, x: '-50%', y: '-50%' }}
        animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%', transition: { duration: DUR.open, ease: EASE.smoothOut } }}
        exit={{ opacity: 0, scale: SCALE.open, x: '-50%', y: '-50%', transition: { duration: DUR.close, ease: EASE.smoothOut } }}
      >
        <h2 id="help-title">Getting around</h2>
        <p>Keys work while the map has focus. Typing in a field never moves you.</p>
        <dl>
          {ROWS.map(([keys, what]) => (
            <div key={what} style={{ display: 'contents' }}>
              <dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
          <button ref={ref} className="btn btn-accent" onClick={onClose}>Got it</button>
        </div>
      </motion.div>
    </>
  )
}
