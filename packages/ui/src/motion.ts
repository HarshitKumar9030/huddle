// Motion tokens (transitions.dev scale). Usage decides the token, never the nearest number:
// open 250 / close 150, panel 400 / 350, toast close 350, text swap 150 (symmetric),
// reveal / emphasis 500, stagger 40 (total under ~300), intent delay 80.
export const DUR = {
  stagger: 0.04, micro: 0.08, press: 0.12, swap: 0.15, close: 0.15, open: 0.25,
  panelClose: 0.35, toastClose: 0.35, panel: 0.4, reveal: 0.5,
} as const
type Bezier = [number, number, number, number]
export const EASE = {
  /** surface open + close, slide, position change (the default) */
  smoothOut: [0.22, 1, 0.36, 1] as Bezier,
  /** kept as an alias so older call sites stay on the default surface curve */
  out: [0.22, 1, 0.36, 1] as Bezier,
  /** icon swap, text swap, text reveal */
  inOut: [0.42, 0, 0.58, 1] as Bezier,
  /** tooltip open / close */
  tooltip: [0, 0, 0.58, 1] as Bezier,
  /** badge / emphasis pop: entrances only, never a close */
  bounce: [0.34, 1.36, 0.64, 1] as Bezier,
}
export const DIST = { swap: 4, shake: 6, base: 8, reveal: 12, panel: 16, badge: 30 } as const
export const SCALE = { press: 0.97, open: 0.96, dropdown: 0.97, tooltip: 0.98, dropdownClose: 0.99 } as const
export const BLUR = { swap: 2, reveal: 3, check: 8 } as const
export const STAGGER = 0.04
