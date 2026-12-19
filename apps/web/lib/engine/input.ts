'use client'

const MOVE: Record<string, [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
}
// Single keys that act on the world. None of them touch devices; media keys will
// require a modifier when they arrive so typing can never unmute anyone.
const ACTIONS: Record<string, string> = {
  KeyE: 'sit',
  KeyF: 'debug',
  KeyC: 'recenter',
  Equal: 'zoomIn',
  NumpadAdd: 'zoomIn',
  Minus: 'zoomOut',
  NumpadSubtract: 'zoomOut',
  KeyM: 'minimap',
  Escape: 'cancel',
}

export function isTextEntry(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type
    return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset'].includes(type)
  }
  return false
}

/**
 * Keyboard movement. Active only while the canvas (or the page body) has focus
 * and no modal or text field owns the keyboard. Movement keys never scroll the page
 * while the world is focused.
 */
export class KeyboardInput {
  private down = new Set<string>()
  /** taps shorter than one tick still move one step */
  private latched = new Set<string>()
  private canvas: HTMLElement | null = null

  constructor(private o: { isLocked: () => boolean; onAction: (a: string) => void; onMoveStart: () => void }) {}

  attach(canvas: HTMLElement) {
    this.canvas = canvas
    window.addEventListener('keydown', this.onDown)
    window.addEventListener('keyup', this.onUp)
    window.addEventListener('focusin', this.onFocusIn)
  }

  detach() {
    window.removeEventListener('keydown', this.onDown)
    window.removeEventListener('keyup', this.onUp)
    window.removeEventListener('focusin', this.onFocusIn)
  }

  clear() {
    this.down.clear()
    this.latched.clear()
  }

  vector() {
    if (this.o.isLocked()) {
      if (this.down.size || this.latched.size) this.clear()
      return { dx: 0, dy: 0 }
    }
    let dx = 0, dy = 0
    const keys = this.latched.size ? new Set([...this.down, ...this.latched]) : this.down
    this.latched.clear()
    for (const k of keys) {
      const m = MOVE[k]
      if (m) { dx += m[0]; dy += m[1] }
    }
    return { dx: Math.sign(dx), dy: Math.sign(dy) }
  }

  private worldHasKeyboard(e: KeyboardEvent) {
    if (this.o.isLocked() || isTextEntry(e.target)) return false
    const a = document.activeElement
    return a === this.canvas || a === document.body || a === null
  }

  private onDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (!this.worldHasKeyboard(e)) return
    if (e.isComposing) return
    if (MOVE[e.code]) {
      e.preventDefault()
      if (!this.down.size) this.o.onMoveStart()
      this.down.add(e.code)
      this.latched.add(e.code)
      return
    }
    const action = ACTIONS[e.code]
    if (action && !e.repeat) {
      e.preventDefault()
      this.o.onAction(action)
    }
  }

  private onUp = (e: KeyboardEvent) => {
    this.down.delete(e.code)
  }

  // focusing any text field (chat, search) stops movement immediately
  private onFocusIn = (e: FocusEvent) => {
    if (isTextEntry(e.target)) this.clear()
  }
}
