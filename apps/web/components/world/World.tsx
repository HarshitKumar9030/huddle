'use client'
import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { CampusEngine } from '@/lib/engine/engine'
import { createStore, initialWorldUI, useStore, type WorldUI } from '@/lib/store'
import type { DevIdentity } from '@/lib/dev-identity'
import { TopBar, Dock, SeatPrompt, NoticeToast, RouteChip, type SideView } from './Hud'
import { Minimap } from './Minimap'
import { Joystick } from './Joystick'
import { Palette } from './Palette'
import { Places } from './Places'
import { DevPanel } from './DevPanel'
import { Help } from './Help'
import { StateScreen } from './StateScreen'
import { RoomBanner } from './RoomBanner'
import { play } from '@/lib/sfx'
import { isDark, useDark } from '@/lib/theme'
import { site } from '@/lib/site'

export type Surface = 'palette' | 'places' | 'help'

export default function World({ identity }: { identity: DevIdentity }) {
  const store = useMemo(() => createStore<WorldUI>({ ...initialWorldUI }), [])
  const hostRef = useRef<HTMLDivElement>(null)
  const tagRef = useRef<HTMLDivElement>(null)
  const [engine, setEngine] = useState<CampusEngine | null>(null)
  const [surfaces, setSurfaces] = useState<Surface[]>([])
  const status = useStore(store, (s) => s.status)
  const touch = useStore(store, (s) => s.touch)
  const minimap = useStore(store, (s) => s.minimap)
  const debug = useStore(store, (s) => s.debug)
  const announce = useStore(store, (s) => s.announce)
  const avatarSheet = `/avatars/v2/sheets/${identity.avatarIndex}.png`
  const dark = useDark()

  // engine lifecycle
  useEffect(() => {
    const host = hostRef.current!
    const e = new CampusEngine(host, store, { avatarSheet, displayName: identity.displayName, night: isDark() })
    let alive = true
    e.init()
      .then(() => { if (alive) { setEngine(e); e.setNameTag(tagRef.current) } })
      .catch((err: unknown) => {
        console.error(err)
        if (alive) store.set({ status: 'error', error: err instanceof Error ? err.message : 'The campus could not load.' })
      })
    if (typeof window !== 'undefined') (window as unknown as { __huddle?: CampusEngine }).__huddle = e
    return () => { alive = false; e.destroy() }
  }, [store, avatarSheet, identity.displayName])

  // dark theme is night on campus
  // the theme wipe covers the screen while this flips, so it can switch instantly
  useEffect(() => { engine?.setNight(dark, true) }, [engine, dark])

  // open / close cues follow the surface stack
  const prevCount = useRef(0)
  useEffect(() => {
    if (surfaces.length > prevCount.current) play('open')
    else if (surfaces.length < prevCount.current) play('close')
    prevCount.current = surfaces.length
  }, [surfaces.length])

  // the side area shows one view at a time: the places list or the map
  const placesOpen = surfaces.includes('places')
  const view: SideView = placesOpen ? 'places' : minimap ? 'map' : null
  const setView = useCallback((v: SideView) => {
    setSurfaces((s) => (v === 'places' ? [...s.filter((x) => x !== 'places'), 'places'] : s.filter((x) => x !== 'places')))
    store.set({ minimap: v === 'map' })
  }, [store])
  // M (engine shortcut, palette) turning the map on takes over from the places list
  const prevMini = useRef(minimap)
  useEffect(() => {
    if (minimap && !prevMini.current && placesOpen) setSurfaces((s) => s.filter((x) => x !== 'places'))
    prevMini.current = minimap
  }, [minimap, placesOpen])

  // modal surfaces own the keyboard; panels do not
  const modalOpen = surfaces.includes('palette') || surfaces.includes('help')
  useEffect(() => { store.set({ inputLocked: modalOpen }) }, [modalOpen, store])
  useEffect(() => { if (modalOpen) engine?.stopAll() }, [modalOpen, engine])

  const open = useCallback((s: Surface) => setSurfaces((v) => [...v.filter((x) => x !== s), s]), [])
  const close = useCallback((s: Surface) => {
    setSurfaces((v) => v.filter((x) => x !== s))
    requestAnimationFrame(() => engine?.focusCanvas())
  }, [engine])

  // global shortcuts: "/" or ⌘K opens search, "?" opens help, Escape closes the topmost surface
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && surfaces.length) {
        e.preventDefault()
        e.stopImmediatePropagation()
        close(surfaces[surfaces.length - 1]!)
        return
      }
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName))
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open('palette'); return }
      if (typing || modalOpen) return
      if (e.key === '/') { e.preventDefault(); open('palette') }
      else if (e.key === '?') { e.preventDefault(); open('help') }
      else if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); setView(placesOpen ? null : 'places') }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [surfaces, open, close, modalOpen, setView, placesOpen])

  return (
    <MotionConfig reducedMotion="user">
      <main className="world" aria-label={`${site.org} campus`}>
        <div ref={hostRef} className="world-canvas" />
        <div ref={tagRef} className="name-tag" aria-hidden="true" style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}>
          <i />{identity.displayName}
        </div>

        {status === 'ready' && engine && (
          <>
            <TopBar store={store} identity={identity} avatarSheet={avatarSheet} onSearch={() => open('palette')} onHelp={() => open('help')} />
            <RoomBanner store={store} engine={engine} />
            <RouteChip store={store} engine={engine} />
            <NoticeToast store={store} />
            <SeatPrompt store={store} engine={engine} />
            <Dock store={store} engine={engine} view={view} onView={setView} onHelp={() => open('help')} />
            {touch && <Joystick engine={engine} />}
            {debug && <DevPanel engine={engine} store={store} />}
            <AnimatePresence>
              {view === 'places' && <Places key="places" engine={engine} store={store} onClose={() => close('places')} />}
              {view === 'map' && <Minimap key="map" engine={engine} store={store} />}
            </AnimatePresence>
            <AnimatePresence>
              {surfaces.includes('palette') && <Palette key="palette" engine={engine} store={store} onClose={() => close('palette')} onPlaces={() => { close('palette'); setView('places') }} onHelp={() => { close('palette'); open('help') }} />}
            </AnimatePresence>
            <AnimatePresence>
              {surfaces.includes('help') && <Help key="help" onClose={() => close('help')} />}
            </AnimatePresence>
          </>
        )}
        <StateScreen store={store} />
        <div className="sr-only" aria-live="polite" aria-atomic="true">{announce}</div>
      </main>
    </MotionConfig>
  )
}
