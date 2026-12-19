'use client'
import { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import type { CampusEngine } from '@/lib/engine/engine'
import type { Store, WorldUI } from '@/lib/store'

const SIZE = 208

export function Minimap({ engine, store }: { engine: CampusEngine; store: Store<WorldUI> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = SIZE * dpr
    c.height = SIZE * dpr
    const ctx = c.getContext('2d')!
    const img = new Image()
    img.src = engine.map.manifest.images.minimap
    const W = engine.map.width
    let last = { x: engine.body.x, y: engine.body.y }
    const draw = (p = last) => {
      last = p
      const s = (SIZE * dpr) / W
      ctx.clearRect(0, 0, c.width, c.height)
      if (img.complete) ctx.drawImage(img, 0, 0, c.width, c.height)
      // you: dot with a halo; shape + colour so it does not rely on colour alone
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.beginPath(); ctx.arc(p.x * s, p.y * s, 6 * dpr, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#2f5bea'
      ctx.beginPath(); ctx.arc(p.x * s, p.y * s, 4 * dpr, 0, Math.PI * 2); ctx.fill()
    }
    img.onload = () => draw()
    const off = engine.onFrame((p) => draw(p))
    return () => { off() }
  }, [engine])

  const onClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * engine.map.width
    const y = ((e.clientY - r.top) / r.height) * engine.map.height
    engine.walkTo(x, y)
    engine.focusCanvas()
  }

  return (
    <section className="hud minimap" aria-label="Minimap">
      <div className="minimap-head">
        <span>Campus</span>
        <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => store.set({ minimap: false })} aria-label="Collapse minimap">
          <ChevronDown size={18} />
        </button>
      </div>
      <canvas ref={ref} onPointerUp={onClick} aria-label="Minimap. Click to walk to a spot. Use the Places list for a keyboard alternative." role="img" data-testid="minimap" />
    </section>
  )
}
