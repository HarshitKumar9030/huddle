'use client'
import { isDark, setThemePref } from './theme'

/**
 * Theme switch as a pixel-GUI wipe: squiggle bands rise from the bottom through the whole
 * screen, clipped by a wavy polygon recomputed every frame (so the edge wriggles as it climbs).
 * Once the new paper covers everything the theme flips underneath, then the cover fades.
 * Reduced motion: switch instantly.
 */
const PAPER = { light: '#f7f3ec', dark: '#17162a' }
const SOFT = { light: '#e1e8fd', dark: '#263063' }
const ACCENT = '#2f5bea'
const RISE_MS = 720
const LAG_MS = 90 // each band trails the one above it
const FADE_MS = 250
const STEP = 4 // px grid for the GUI look

let running = false

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) // in-out cubic: a sweep, not a pop

function edge(w: number, h: number, p: number, phase: number, amp: number) {
  // p: 0 → edge below the screen, 1 → edge above it
  const base = h + amp * 2 - p * (h + amp * 4)
  const pts: string[] = []
  const cols = Math.ceil(w / (STEP * 4))
  for (let i = 0; i <= cols; i++) {
    const x = Math.min(w, i * STEP * 4)
    const y = base + Math.sin(x * 0.012 + phase) * amp + Math.sin(x * 0.031 - phase * 1.4) * amp * 0.45
    const q = Math.round(y / STEP) * STEP
    // staircase: hold each level for one column so the squiggle reads as pixels
    if (i > 0) pts.push(`${x}px ${pts.length ? pts[pts.length - 1]!.split(' ')[1] : `${q}px`}`)
    pts.push(`${x}px ${q}px`)
  }
  pts.push(`${w}px ${h + amp * 3}px`, `0px ${h + amp * 3}px`)
  return `polygon(${pts.join(',')})`
}

export function switchTheme() {
  const toDark = !isDark()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || running) {
    if (!running) setThemePref(toDark ? 'dark' : 'light')
    return
  }
  running = true
  const key = toDark ? 'dark' : 'light'
  const root = document.createElement('div')
  root.setAttribute('aria-hidden', 'true')
  root.className = 'theme-wipe'
  const layers = [ACCENT, SOFT[key], PAPER[key]].map((color, i) => {
    const el = document.createElement('div')
    el.className = 'theme-wipe-band'
    el.style.background = color
    el.style.zIndex = String(i)
    root.appendChild(el)
    return el
  })
  document.body.appendChild(root)

  const w = window.innerWidth, h = window.innerHeight
  const amp = Math.max(14, Math.min(34, w * 0.022))
  const t0 = performance.now()
  let flipped = false
  const frame = (now: number) => {
    const t = now - t0
    layers.forEach((el, i) => {
      const p = ease(Math.min(1, Math.max(0, (t - i * LAG_MS) / RISE_MS)))
      el.style.clipPath = edge(w, h, p, t / 140 + i * 1.7, amp * (1 - i * 0.18))
    })
    const done = t >= RISE_MS + LAG_MS * (layers.length - 1)
    if (done && !flipped) {
      flipped = true
      setThemePref(toDark ? 'dark' : 'light')
      // let the new theme paint under the cover, then lift it
      requestAnimationFrame(() => {
        root.style.transition = `opacity ${FADE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
        root.style.opacity = '0'
        setTimeout(() => { root.remove(); running = false }, FADE_MS + 30)
      })
      return
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
