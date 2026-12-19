'use client'
import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import type { Spawn, Welcome } from '@huddle/protocol'
import { CampusEngine } from '@/lib/engine/engine'
import { createStore, initialWorldUI, useStore, type WorldUI } from '@/lib/store'
import { WorldLink } from '@/lib/net'
import { CallController } from '@/lib/call'
import { TopBar, Dock, SeatPrompt, NoticeToast, RouteChip, type SideView } from './Hud'
import { Minimap } from './Minimap'
import { Joystick } from './Joystick'
import { Palette } from './Palette'
import { Places } from './Places'
import { DevPanel } from './DevPanel'
import { Help } from './Help'
import { StateScreen } from './StateScreen'
import { RoomBanner } from './RoomBanner'
import { CallPrompt, CallStage, CallControls } from './Call'
import { play } from '@/lib/sfx'
import { isDark, useDark } from '@/lib/theme'
import { site } from '@/lib/site'
import type { Entry } from './WorldClient'

export type Surface = 'palette' | 'places' | 'help'

const SPAWN_KEY = 'huddle.spawnSeat'
const savedSpawn = () => { try { return localStorage.getItem(SPAWN_KEY) } catch { return null } }

export default function World({ entry }: { entry: Entry }) {
  const identity = entry.identity
  const me = identity.id
  const store = useMemo(() => createStore<WorldUI>({ ...initialWorldUI }), [])
  const hostRef = useRef<HTMLDivElement>(null)
  const tagRef = useRef<HTMLDivElement>(null)
  const peerTagsRef = useRef<HTMLDivElement>(null)
  const [engine, setEngine] = useState<CampusEngine | null>(null)
  const engineRef = useRef<CampusEngine | null>(null)
  const [boot, setBoot] = useState<{ spawn: Spawn | null } | null>(null)
  const pendingWelcome = useRef<Welcome | null>(null)
  const linkRef = useRef<WorldLink | null>(null)
  const call = useMemo(() => new CallController(), [])
  const [callBusy, setCallBusy] = useState(false)
  const busyRef = useRef(false)
  const peersRef = useRef(new Map<string, string | null>()) // peer id → room
  const [surfaces, setSurfaces] = useState<Surface[]>([])
  const status = useStore(store, (s) => s.status)
  const touch = useStore(store, (s) => s.touch)
  const minimap = useStore(store, (s) => s.minimap)
  const debug = useStore(store, (s) => s.debug)
  const announce = useStore(store, (s) => s.announce)
  const avatarSheet = `/avatars/v2/sheets/${identity.avatarIndex}.png`
  const dark = useDark()

  const roomCounts = useCallback(() => {
    const counts: Record<string, number> = {}
    for (const r of peersRef.current.values()) if (r) counts[r] = (counts[r] ?? 0) + 1
    store.set({ peerCount: peersRef.current.size, roomPeople: counts })
  }, [store])

  const applyWelcome = useCallback((w: Welcome, e: CampusEngine) => {
    e.clearPeers()
    peersRef.current.clear()
    for (const p of w.peers) { e.addPeer(p); peersRef.current.set(p.id, p.room) }
    e.resetSeats(w.seats, me)
    roomCounts()
    store.set({ calls: Object.fromEntries(w.calls.map((c) => [c.room, c])) })
  }, [me, roomCounts, store])

  // ---------- live campus: connect first, so the server can place us (seat or gate) ----------
  useEffect(() => {
    let alive = true
    let first = true
    let decided = false
    const decide = (spawn: Spawn | null) => { if (!decided && alive) { decided = true; setBoot({ spawn }) } }
    void (async () => {
      let version = ''
      try { version = ((await fetch('/campus/current.json', { cache: 'no-store' }).then((r) => r.json())) as { version: string }).version } catch { /* the engine shows the error */ }
      if (!alive) return
      const link = new WorldLink(
        entry.url,
        async () => {
          if (first) { first = false; return entry.ticket }
          const r = await fetch('/api/world/ticket', { cache: 'no-store' })
          return ((await r.json()) as { ticket: string }).ticket
        },
        version,
        savedSpawn,
        {
          welcome: (w) => {
            if (!decided) {
              pendingWelcome.current = w
              if (w.spawn.fallback === 'unknown') { try { localStorage.removeItem(SPAWN_KEY) } catch { /* private mode */ } }
              decide(w.spawn)
              return
            }
            const e = engineRef.current
            if (!e) { pendingWelcome.current = w; return }
            // reconnect: refresh everyone; if the server put us somewhere else, go there
            const b = e.snapshot()
            if (Math.hypot(b.x - w.spawn.x, b.y - w.spawn.y) > 2) e.correct(w.spawn.x, w.spawn.y, w.spawn.facing)
            applyWelcome(w, e)
          },
          peerJoin: (p) => { engineRef.current?.addPeer(p); peersRef.current.set(p.id, p.room); roomCounts() },
          peerLeave: (id) => { engineRef.current?.removePeer(id); peersRef.current.delete(id); roomCounts() },
          peerUpdate: (p) => { engineRef.current?.updatePeer(p.id, p.seat); peersRef.current.set(p.id, p.room); roomCounts() },
          moves: (m) => engineRef.current?.movePeers(m),
          seat: (seat, by) => { engineRef.current?.setSeat(seat, by, me); if (by && by !== me) engineRef.current?.updatePeer(by, seat) },
          call: (room, state) => store.set((s) => {
            const calls = { ...s.calls }
            if (state) calls[room] = state
            else delete calls[room]
            return { calls }
          }),
          callRemoved: (room) => {
            void call.leave()
            store.set({ inCall: null })
            const name = engineRef.current?.map.roomsById.get(room)?.name ?? 'the room'
            engineRef.current?.toast('info', `You left the call when you left ${name}.`)
          },
          correct: (x, y, f) => engineRef.current?.correct(x, y, f),
          status: (s, reason) => {
            store.set({ online: s })
            if (s === 'offline') decide(null)
            if (reason && reason !== 'map-version') engineRef.current?.toast('info', reason)
          },
        },
      )
      linkRef.current = link
      link.connect()
      // never hold the gate for long: walk alone if the live campus is not answering
      setTimeout(() => decide(null), 4000)
    })()
    return () => { alive = false; linkRef.current?.close(); linkRef.current = null; call.destroy() }
  }, [entry, me, store, call, applyWelcome, roomCounts])

  // ---------- engine ----------
  useEffect(() => {
    if (!boot) return
    const host = hostRef.current!
    const e = new CampusEngine(host, store, { avatarSheet, displayName: identity.displayName, night: isDark(), spawn: boot.spawn ?? undefined })
    let alive = true
    e.init()
      .then(() => {
        if (!alive) return
        engineRef.current = e
        e.setNameTag(tagRef.current)
        e.setTagLayer(peerTagsRef.current)
        const link = linkRef.current
        if (link) e.setNet({ move: (m) => link.move(m), claimSeat: (s) => link.claimSeat(s), releaseSeat: () => link.releaseSeat() })
        const w = pendingWelcome.current
        pendingWelcome.current = null
        if (w) {
          applyWelcome(w, e)
          if (w.spawn.fallback === 'taken' && w.spawn.seat) {
            const seat = e.map.manifest.seats.find((x) => x.id === w.spawn.seat)
            if (seat) e.toast('info', `Your seat was taken, so you’re at ${e.seatLabel(seat)}.`)
          }
        }
        const pref = savedSpawn()
        const seat = pref ? e.map.manifest.seats.find((x) => x.id === pref) : undefined
        if (seat) store.set({ spawnSeat: { id: seat.id, label: e.seatLabel(seat) } })
        setEngine(e)
      })
      .catch((err: unknown) => {
        console.error(err)
        if (alive) store.set({ status: 'error', error: err instanceof Error ? err.message : 'The campus could not load.' })
      })
    if (typeof window !== 'undefined') (window as unknown as { __huddle?: CampusEngine }).__huddle = e
    return () => { alive = false; engineRef.current = null; e.destroy() }
  }, [boot, store, avatarSheet, identity.displayName, applyWelcome])

  // dark theme is night on campus; the theme wipe covers the screen while this flips
  useEffect(() => { engine?.setNight(dark, true) }, [engine, dark])

  // ---------- spawn seat ----------
  const setSpawnSeat = useCallback((seat: { id: string; label: string } | null) => {
    try { if (seat) localStorage.setItem(SPAWN_KEY, seat.id); else localStorage.removeItem(SPAWN_KEY) } catch { /* private mode */ }
    store.set({ spawnSeat: seat })
    engine?.toast('info', seat ? `You’ll start at ${seat.label} next time.` : 'You’ll start at the gate next time.')
    play(seat ? 'chime' : 'tap')
  }, [store, engine])

  // ---------- calls ----------
  const startOrJoin = useCallback(async () => {
    const link = linkRef.current
    const s = store.get()
    if (!link || !s.roomId || busyRef.current) return
    busyRef.current = true
    setCallBusy(true)
    const r = s.calls[s.roomId] ? await link.joinCall() : await link.startCall()
    if (!r.ok) engine?.toast('error', r.reason)
    else {
      store.set({ inCall: r.grant.room })
      await call.join(r.grant)
    }
    busyRef.current = false
    setCallBusy(false)
    engine?.focusCanvas()
  }, [store, call, engine])
  const leaveCall = useCallback(() => {
    linkRef.current?.leaveCall()
    void call.leave()
    store.set({ inCall: null })
    engine?.focusCanvas()
  }, [call, store, engine])
  // if the media connection drops on its own, leave the call on the server too
  useEffect(() => call.subscribe(() => {
    if (call.state.status === 'idle' && store.get().inCall && !busyRef.current) { linkRef.current?.leaveCall(); store.set({ inCall: null }) }
  }), [call, store])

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
        <div ref={peerTagsRef} className="peer-tags" aria-hidden="true" />
        <div ref={tagRef} className="name-tag" aria-hidden="true" style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}>
          <i />{identity.displayName}
        </div>

        {status === 'ready' && engine && (
          <>
            <TopBar store={store} identity={identity} avatarSheet={avatarSheet} onSearch={() => open('palette')} onHelp={() => open('help')} onClearSpawn={() => setSpawnSeat(null)} />
            <RoomBanner store={store} engine={engine} />
            <CallStage call={call} store={store} />
            <RouteChip store={store} engine={engine} />
            <NoticeToast store={store} />
            <SeatPrompt store={store} engine={engine} onSetSpawn={setSpawnSeat} />
            <CallPrompt store={store} busy={callBusy} onStartOrJoin={() => void startOrJoin()} />
            <CallControls call={call} onLeave={leaveCall} />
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
