'use client'
import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { DUR, EASE, DIST } from '@huddle/ui/motion'
import type { CampusEngine } from '@/lib/engine/engine'
import type { Store, WorldUI } from '@/lib/store'
import { isDark } from '@/lib/theme'

const SIZE = 208
const ACCENT = '#2f5bea'

/**
 * Campus overview. Drawn every frame on its own canvas: a breathing "you" dot, the room you are in
 * washed in accent, the rest of your walk as a marching dashed line to a bobbing pin, and ripples
 * where you hover and click. Reduced motion keeps the information and drops the movement.
 */
export function Minimap({ engine, store }: { engine: CampusEngine; store: Store<WorldUI> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()
  const hover = useRef<{ x: number; y: number } | null>(null)
  const ripples = useRef<{ x: number; y: number; t: number }[]>([])

  useEffect(() => {
    const c = ref.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = SIZE * dpr
    c.height = SIZE * dpr
    const ctx = c.getContext('2d')!
    const img = new Image()
    img.src = engine.map.manifest.images.minimap
    const W = engine.map.width
    const s = (SIZE * dpr) / W
    let roomAlpha = 0
    let lastRoom: string | null = null
    let dot = { x: engine.body.x, y: engine.body.y }
    let raf = 0
    const start = performance.now()

    const frame = (now: number) => {
      const t = (now - start) / 1000
      ctx.clearRect(0, 0, c.width, c.height)
      if (img.complete) ctx.drawImage(img, 0, 0, c.width, c.height)

      // room wash: fades in on entry, out on exit
      const roomId = store.get().roomId
      if (roomId) lastRoom = roomId
      roomAlpha += ((roomId ? 1 : 0) - roomAlpha) * (reduce ? 1 : 0.12)
      const room = lastRoom ? engine.map.roomsById.get(lastRoom) : null
      if (room && roomAlpha > 0.01) {
        const [bx, by, bw, bh] = room.bounds as [number, number, number, number]
        ctx.fillStyle = `rgba(47,91,234,${0.22 * roomAlpha})`
        ctx.beginPath(); ctx.roundRect(bx * s, by * s, bw * s, bh * s, 4 * dpr); ctx.fill()
      }

      // the rest of the walk
      const route = engine.route
      dot.x += (engine.body.x - dot.x) * (reduce ? 1 : 0.35)
      dot.y += (engine.body.y - dot.y) * (reduce ? 1 : 0.35)
      if (route.length) {
        ctx.save()
        ctx.strokeStyle = isDark() ? 'rgba(255,255,255,0.9)' : ACCENT
        ctx.lineWidth = 2 * dpr
        ctx.lineCap = 'round'
        ctx.setLineDash([3 * dpr, 4 * dpr])
        ctx.lineDashOffset = reduce ? 0 : -t * 14 * dpr
        ctx.beginPath(); ctx.moveTo(dot.x * s, dot.y * s)
        for (const [x, y] of route) ctx.lineTo(x * s, y * s)
        ctx.stroke()
        ctx.restore()
        const [gx, gy] = route[route.length - 1]!
        const bob = reduce ? 0 : Math.sin(t * 5) * 1.5 * dpr
        ctx.fillStyle = ACCENT
        ctx.beginPath(); ctx.arc(gx * s, gy * s - 7 * dpr + bob, 4 * dpr, 0, Math.PI * 2); ctx.fill()
        ctx.beginPath(); ctx.moveTo(gx * s - 3 * dpr, gy * s - 5 * dpr + bob); ctx.lineTo(gx * s + 3 * dpr, gy * s - 5 * dpr + bob); ctx.lineTo(gx * s, gy * s + bob); ctx.fill()
      }

      // hover ring
      if (hover.current) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'
        ctx.lineWidth = 1.5 * dpr
        ctx.beginPath(); ctx.arc(hover.current.x * dpr, hover.current.y * dpr, 6 * dpr, 0, Math.PI * 2); ctx.stroke()
      }

      // click ripples, 600 ms each
      ripples.current = ripples.current.filter((r) => now - r.t < 600)
      for (const r of ripples.current) {
        const k = (now - r.t) / 600
        const e = 1 - Math.pow(1 - k, 3)
        ctx.strokeStyle = `rgba(47,91,234,${1 - k})`
        ctx.lineWidth = 2 * dpr
        ctx.beginPath(); ctx.arc(r.x * dpr, r.y * dpr, (4 + 14 * e) * dpr, 0, Math.PI * 2); ctx.stroke()
      }

      // you: breathing halo, then the dot (shape and colour, not colour alone)
      const px = dot.x * s, py = dot.y * s
      if (!reduce) {
        const k = (t % 1.8) / 1.8
        ctx.fillStyle = `rgba(47,91,234,${0.35 * (1 - k)})`
        ctx.beginPath(); ctx.arc(px, py, (6 + 10 * k) * dpr, 0, Math.PI * 2); ctx.fill()
      }
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.beginPath(); ctx.arc(px, py, 6 * dpr, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = ACCENT
      ctx.beginPath(); ctx.arc(px, py, 4 * dpr, 0, Math.PI * 2); ctx.fill()

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [engine, store, reduce])

  const local = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const k = SIZE / r.width
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height }
  }
  const onClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = local(e)
    ripples.current.push({ x: p.x, y: p.y, t: performance.now() })
    engine.walkTo(p.fx * engine.map.width, p.fy * engine.map.height)
    engine.focusCanvas()
  }

  return (
    <motion.section
      className="hud minimap"
      aria-label="Minimap"
      style={{ transformOrigin: '100% 100%' }}
      initial={{ opacity: 0, y: DIST.panel, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: DUR.panel, ease: EASE.smoothOut } }}
      exit={{ opacity: 0, y: DIST.base, scale: 0.98, transition: { duration: DUR.panelClose, ease: EASE.smoothOut } }}
    >
      <div className="minimap-head">
        <span>Campus</span>
        <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => store.set({ minimap: false })} aria-label="Collapse minimap" data-sfx="close">
          <ChevronDown size={18} />
        </button>
      </div>
      <canvas
        ref={ref}
        onPointerUp={onClick}
        onPointerMove={(e) => { const p = local(e); hover.current = { x: p.x, y: p.y } }}
        onPointerLeave={() => { hover.current = null }}
        aria-label="Minimap. Click to walk to a spot. Use the Places list for a keyboard alternative."
        role="img"
        data-testid="minimap"
      />
    </motion.section>
  )
}
