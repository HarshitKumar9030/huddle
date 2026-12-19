'use client'
import { AnimatePresence, motion } from 'motion/react'
import { DUR, EASE } from '@huddle/ui/motion'
import { useEffect, useState } from 'react'
import { useStore, type Store, type WorldUI } from '@/lib/store'
import { TextSwap } from './Hud'

const TIPS = [
  'Walk with WASD or the arrow keys.',
  'Click anywhere to walk there.',
  'Press / to search places and seats.',
  'Press E next to a chair to sit.',
  'Press P for a list of every room.',
]

function Tips() {
  const [i, setI] = useState(0)
  useEffect(() => { const t = setInterval(() => setI((v) => (v + 1) % TIPS.length), 2200); return () => clearInterval(t) }, [])
  return <p className="state-tip"><TextSwap name={TIPS[i]!} className="state-tip-text" /></p>
}

/** Loading, error and reload states that cover the world. */
export function StateScreen({ store }: { store: Store<WorldUI> }) {
  const status = useStore(store, (s) => s.status)
  const progress = useStore(store, (s) => s.progress)
  const error = useStore(store, (s) => s.error)
  return (
    <AnimatePresence>
      {status !== 'ready' && (
        <motion.div className="state" key="state" exit={{ opacity: 0, transition: { duration: DUR.panelClose, ease: EASE.smoothOut } }} data-testid={`state-${status}`}>
          <div className="state-card" role={status === 'loading' ? 'status' : 'alert'}>
            {status === 'loading' && (
              <>
                <div className="state-walker" aria-hidden="true"><span className="walker" data-row="0" style={{ backgroundImage: 'url(/avatars/v2/sheets/7.png)' }} /></div>
                <h1>Opening the gate…</h1>
                <Tips />
                <div className="progress" aria-label="Loading progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div style={{ transform: `scaleX(${Math.max(0.05, progress)})` }} />
                </div>
              </>
            )}
            {status === 'error' && (
              <>
                <h1>The campus didn’t load</h1>
                <p>{error ?? 'Something went wrong while loading the map.'} Check your connection and try again.</p>
                <div><button className="btn btn-accent" onClick={() => location.reload()}>Try again</button></div>
              </>
            )}
            {status === 'reload' && (
              <>
                <h1>The campus changed</h1>
                <p>{error ?? 'A new campus map is available.'} You’ve stopped where you were; nothing is lost.</p>
                <div><button className="btn btn-accent" onClick={() => location.reload()}>Reload campus</button></div>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
