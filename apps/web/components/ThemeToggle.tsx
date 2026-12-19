'use client'
import { useId, useSyncExternalStore } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { DUR, EASE, STAGGER } from '@huddle/ui/motion'
import { useDark } from '@/lib/theme'
import { switchTheme } from '@/lib/theme-wipe'

// eight short rays, every 45°, pointing out from the centre
const RAYS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4
  return { x1: 12 + Math.cos(a) * 8, y1: 12 + Math.sin(a) * 8, x2: 12 + Math.cos(a) * 10.5, y2: 12 + Math.sin(a) * 10.5 }
})
const noop = () => () => {}

/**
 * Sun and moon as one object: a quarter turn carries the change, the rays draw back into the
 * disc, the disc grows, and a bite slides over it. The page itself still changes under the
 * squiggle wipe (lib/theme-wipe). The icon shows the current theme.
 */
export function ThemeToggle({ className = 'icon-btn', onToggled }: { className?: string; onToggled?: () => void }) {
  const dark = useDark()
  const reduce = useReducedMotion()
  const mask = useId()
  // the server can't know the theme: hold the icon until the page has said which it is
  const known = useSyncExternalStore(noop, () => true, () => false)
  const t = (delay = 0) => (reduce ? { duration: 0 } : { duration: DUR.reveal, ease: EASE.smoothOut, delay })
  return (
    <button
      type="button"
      className={`${className} theme-toggle`}
      onClick={() => { switchTheme(); onToggled?.() }}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Light theme' : 'Dark theme'}
      data-sfx="switch"
      data-testid="theme-toggle"
    >
      <span className="theme-toggle-icon" style={{ opacity: known ? 1 : 0 }}>
      <motion.svg
        aria-hidden="true"
        width={20}
        height={20}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        initial={false}
        animate={{ rotate: dark ? 0 : -90 }}
        transition={t()}
      >
        <mask id={mask}>
          <rect width={24} height={24} fill="white" />
          {/* the bite: parked off the corner for the sun, slid over the disc for the moon */}
          <motion.circle r={7.5} fill="black" initial={false} animate={dark ? { cx: 17, cy: 6.5 } : { cx: 31, cy: -7 }} transition={t()} />
        </mask>
        <motion.circle cx={12} cy={12} mask={`url(#${mask})`} fill="currentColor" stroke="none" initial={false} animate={{ r: dark ? 9 : 4.6 }} transition={t()} />
        {RAYS.map((r, i) => (
          <motion.line
            key={i}
            x1={r.x1}
            y1={r.y1}
            initial={false}
            // each ray retracts toward the disc on the way to night, and grows back last on the way to day
            animate={dark ? { x2: r.x1, y2: r.y1, opacity: 0 } : { x2: r.x2, y2: r.y2, opacity: 1 }}
            transition={reduce ? { duration: 0 } : { duration: DUR.open, ease: EASE.smoothOut, delay: dark ? i * (STAGGER / 2) : DUR.swap + i * (STAGGER / 2) }}
          />
        ))}
      </motion.svg>
      </span>
    </button>
  )
}
