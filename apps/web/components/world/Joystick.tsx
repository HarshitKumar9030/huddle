'use client'
import { useRef } from 'react'
import type { CampusEngine } from '@/lib/engine/engine'

const R = 40

/** Touch joystick: analog direction, writes straight to the engine (no React state per move). */
export function Joystick({ engine }: { engine: CampusEngine }) {
  const knob = useRef<HTMLDivElement>(null)
  const origin = useRef<{ x: number; y: number; id: number } | null>(null)

  const move = (e: React.PointerEvent) => {
    const o = origin.current
    if (!o || o.id !== e.pointerId) return
    let dx = e.clientX - o.x, dy = e.clientY - o.y
    const d = Math.hypot(dx, dy)
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R }
    knob.current!.style.transform = `translate(${dx}px, ${dy}px)`
    const mag = Math.min(1, d / R)
    engine.setJoystick(mag < 0.2 ? 0 : (dx / R), mag < 0.2 ? 0 : (dy / R))
  }
  const end = (e: React.PointerEvent) => {
    if (origin.current?.id !== e.pointerId) return
    origin.current = null
    knob.current!.style.transform = ''
    engine.setJoystick(0, 0)
  }

  return (
    <div
      className="hud joystick"
      role="application"
      aria-label="Movement joystick"
      data-testid="joystick"
      onPointerDown={(e) => {
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
        const r = e.currentTarget.getBoundingClientRect()
        origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId }
        move(e)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div ref={knob} className="joystick-knob" />
    </div>
  )
}
