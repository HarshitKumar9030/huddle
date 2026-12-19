'use client'
/**
 * UI and world sound, synthesized with WebAudio: no audio files, nothing to license.
 * - Never autoplays: the context is created only after a user gesture.
 * - Mute is remembered per browser; footsteps have their own switch.
 * - Every sound is short, quiet and soft-attacked so nothing clicks.
 */
export type Sfx =
  | 'tap' | 'open' | 'close' | 'switch' | 'chime' | 'error'
  | 'sit' | 'stand' | 'step' | 'enter' | 'leave' | 'zoom' | 'marker'

const KEY = 'huddle.sound'
type Prefs = { muted: boolean; steps: boolean; volume: number }
const DEFAULTS: Prefs = { muted: false, steps: true, volume: 0.5 }

let ctx: AudioContext | null = null
let master: GainNode | null = null
let unlocked = false
let prefs: Prefs = DEFAULTS
const subs = new Set<() => void>()
const last: Partial<Record<Sfx, number>> = {}

function load() {
  if (typeof window === 'undefined') return
  try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { prefs = DEFAULTS }
}
load()

export function soundPrefs(): Prefs { return prefs }
export function subscribeSound(f: () => void) { subs.add(f); return () => { subs.delete(f) } }
export function setSoundPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p }
  try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* private mode */ }
  if (master && ctx) master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.volume, ctx.currentTime, 0.02)
  subs.forEach((f) => f())
}

/** Call from a user gesture (pointerdown / keydown). Safe to call repeatedly. */
export function unlockAudio() {
  if (unlocked || typeof window === 'undefined') return
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = prefs.muted ? 0 : prefs.volume
  // gentle bus compression keeps stacked sounds from spiking
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -18
  comp.ratio.value = 4
  master.connect(comp).connect(ctx.destination)
  unlocked = true
  void ctx.resume()
}

interface Tone { f: number; f2?: number; t?: number; d: number; g: number; type?: OscillatorType; a?: number }

function tone(o: Tone) {
  if (!ctx || !master) return
  const t0 = ctx.currentTime + (o.t ?? 0)
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.f, t0)
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + o.d)
  const a = o.a ?? 0.006
  env.gain.setValueAtTime(0, t0)
  env.gain.linearRampToValueAtTime(o.g, t0 + a)
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d)
  osc.connect(env).connect(master)
  osc.start(t0)
  osc.stop(t0 + o.d + 0.02)
}

let noiseBuf: AudioBuffer | null = null
function noise(o: { d: number; g: number; f: number; q?: number; t?: number; type?: BiquadFilterType }) {
  if (!ctx || !master) return
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate)
    const ch = noiseBuf.getChannelData(0)
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1
  }
  const t0 = ctx.currentTime + (o.t ?? 0)
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const filt = ctx.createBiquadFilter()
  filt.type = o.type ?? 'bandpass'
  filt.frequency.value = o.f
  filt.Q.value = o.q ?? 1.2
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, t0)
  env.gain.linearRampToValueAtTime(o.g, t0 + 0.004)
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d)
  src.connect(filt).connect(env).connect(master)
  src.start(t0)
  src.stop(t0 + o.d + 0.02)
}

let stepFlip = false
const RECIPES: Record<Sfx, () => void> = {
  tap: () => tone({ f: 880, f2: 660, d: 0.06, g: 0.08, type: 'triangle' }),
  open: () => { tone({ f: 520, f2: 780, d: 0.12, g: 0.07, type: 'sine' }); tone({ f: 1040, d: 0.08, g: 0.025, t: 0.03 }) },
  close: () => tone({ f: 700, f2: 440, d: 0.1, g: 0.06, type: 'sine' }),
  switch: () => tone({ f: 1200, d: 0.035, g: 0.05, type: 'square', a: 0.002 }),
  chime: () => { tone({ f: 784, d: 0.5, g: 0.06 }); tone({ f: 1175, d: 0.6, g: 0.045, t: 0.08 }); tone({ f: 1568, d: 0.5, g: 0.02, t: 0.16 }) },
  error: () => { tone({ f: 220, f2: 180, d: 0.16, g: 0.08, type: 'triangle' }); tone({ f: 196, f2: 150, d: 0.18, g: 0.06, type: 'triangle', t: 0.09 }) },
  sit: () => { noise({ d: 0.09, g: 0.12, f: 420, q: 0.8 }); tone({ f: 330, f2: 220, d: 0.12, g: 0.05 }) },
  stand: () => { noise({ d: 0.07, g: 0.08, f: 700, q: 0.8 }); tone({ f: 260, f2: 390, d: 0.1, g: 0.04 }) },
  step: () => { stepFlip = !stepFlip; noise({ d: 0.05, g: 0.05, f: stepFlip ? 900 : 760, q: 2.4 }) },
  enter: () => { tone({ f: 523, d: 0.28, g: 0.05 }); tone({ f: 659, d: 0.32, g: 0.04, t: 0.07 }); tone({ f: 784, d: 0.36, g: 0.035, t: 0.14 }) },
  leave: () => { tone({ f: 659, d: 0.22, g: 0.035 }); tone({ f: 523, d: 0.26, g: 0.03, t: 0.07 }) },
  zoom: () => tone({ f: 600, f2: 900, d: 0.07, g: 0.035, type: 'sine' }),
  marker: () => { tone({ f: 990, d: 0.06, g: 0.045, type: 'triangle' }); noise({ d: 0.04, g: 0.03, f: 3000, q: 3 }) },
}
/** minimum spacing per sound, so held keys and fast clicks never machine-gun */
const GAP: Partial<Record<Sfx, number>> = { step: 90, switch: 40, tap: 40, zoom: 60, marker: 60, error: 250 }

export function play(name: Sfx) {
  if (!unlocked || prefs.muted || !ctx) return
  if (name === 'step' && !prefs.steps) return
  const now = performance.now()
  const gap = GAP[name] ?? 30
  if (now - (last[name] ?? -1e9) < gap) return
  last[name] = now
  if (ctx.state === 'suspended') void ctx.resume()
  RECIPES[name]()
}
