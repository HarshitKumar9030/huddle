'use client'
import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { canSetMusic, type ChatChannel, type ChatMessage, type MusicMeta, type Role, type Spawn, type Status, type Welcome } from '@huddle/protocol'
import { CampusEngine } from '@/lib/engine/engine'
import { createStore, initialWorldUI, useStore, type Ping, type WorldUI } from '@/lib/store'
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
import { ChatPanel, EditProfile, InvitePicker, MakerCard, MusicEditor, Pings, RoomMusic, sheetOf, type Person, type PeopleActions } from './Social'
import { soundPrefs, subscribeSound } from '@/lib/sfx'
import { play } from '@/lib/sfx'
import { isDark, useDark } from '@/lib/theme'
import { site } from '@/lib/site'
import type { Entry } from './WorldClient'

export type Surface = 'palette' | 'places' | 'help' | 'profile' | 'invite' | 'music'
const MODALS: Surface[] = ['palette', 'help', 'profile', 'invite', 'music']
const CHAT_KEEP = 300

const SPAWN_KEY = 'huddle.spawnSeat'
const STATUS_KEY = 'huddle.status'
const savedStatus = (): Status => { try { const v = localStorage.getItem(STATUS_KEY); return v === 'busy' || v === 'focus' ? v : 'free' } catch { return 'free' } }
const savedSpawn = () => { try { return localStorage.getItem(SPAWN_KEY) } catch { return null } }

export default function World({ entry }: { entry: Entry }) {
  const identity = entry.identity
  const me = identity.id
  const store = useMemo(() => createStore<WorldUI>({ ...initialWorldUI, myStatus: typeof window === 'undefined' ? 'free' : savedStatus(), me: { id: identity.id, name: identity.displayName, avatar: identity.avatarIndex, role: identity.role } }), [identity])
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
  const peersRef = useRef(new Map<string, Person>())
  const [invite, setInvite] = useState<'start' | 'add' | null>(null)
  const myName = useStore(store, (s) => s.me.name)
  const myRole = useStore(store, (s) => s.me.role)
  const [surfaces, setSurfaces] = useState<Surface[]>([])
  const status = useStore(store, (s) => s.status)
  const touch = useStore(store, (s) => s.touch)
  const minimap = useStore(store, (s) => s.minimap)
  const debug = useStore(store, (s) => s.debug)
  const announce = useStore(store, (s) => s.announce)
  // the sheet the engine boots with; later changes swap it in place
  const avatarSheet = useMemo(() => sheetOf(identity.avatarIndex), [identity.avatarIndex])
  const dark = useDark()

  const roomCounts = useCallback(() => {
    const counts: Record<string, number> = {}
    for (const p of peersRef.current.values()) if (p.room) counts[p.room] = (counts[p.room] ?? 0) + 1
    store.set({ peerCount: peersRef.current.size, roomPeople: counts, people: [...peersRef.current.values()].sort((a, b) => a.name.localeCompare(b.name)) })
  }, [store])

  const applyWelcome = useCallback((w: Welcome, e: CampusEngine) => {
    e.clearPeers()
    peersRef.current.clear()
    for (const p of w.peers) { e.addPeer(p); peersRef.current.set(p.id, { id: p.id, name: p.name, avatar: p.avatar, role: p.role, room: p.room, status: p.status }) }
    e.resetSeats(w.seats, me)
    roomCounts()
    store.set({ calls: Object.fromEntries(w.calls.map((c) => [c.room, c])), music: w.music, clockOffset: w.now - Date.now(), me: { id: w.you.id, name: w.you.name, avatar: w.you.avatar, role: w.you.role } })
  }, [me, roomCounts, store])

  // newest first, at most three; the same person's newer ping replaces their older one
  const addPing = useCallback((p: Ping) => store.set((s) => ({ pings: [p, ...s.pings.filter((x) => !(x.from.id === p.from.id && x.kind === p.kind))].slice(0, 3) })), [store])

  const addChat = useCallback((m: ChatMessage) => store.set((s) => {
    if (s.chat.some((x) => x.id === m.id)) return {}
    const mine = m.from.id === s.me.id
    const seen = s.chatOpen && (s.chatChannel === m.channel)
    return { chat: [...s.chat, m].slice(-CHAT_KEEP), chatUnread: mine || seen ? s.chatUnread : s.chatUnread + 1 }
  }), [store])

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
          peerJoin: (p) => { engineRef.current?.addPeer(p); peersRef.current.set(p.id, { id: p.id, name: p.name, avatar: p.avatar, role: p.role, room: p.room, status: p.status }); roomCounts() },
          peerProfile: (p) => {
            engineRef.current?.setPeerProfile(p.id, p.name, p.avatar)
            const was = peersRef.current.get(p.id)
            if (was) peersRef.current.set(p.id, { ...was, name: p.name, avatar: p.avatar, role: p.role, status: p.status })
            roomCounts()
          },
          waved: (from, at) => { addPing({ id: `w:${from.id}:${at}`, kind: 'wave', from, room: null, at }); play('chime') },
          invited: (from, room, at) => { addPing({ id: `i:${from.id}:${at}`, kind: 'invite', from, room, at }); play('chime') },
          music: (room, m) => store.set((s) => {
            const music = { ...s.music }
            if (m) music[room] = m
            else delete music[room]
            return { music }
          }),
          chat: (m) => addChat(m),
          peerLeave: (id) => { engineRef.current?.removePeer(id); peersRef.current.delete(id); roomCounts() },
          peerUpdate: (p) => { engineRef.current?.updatePeer(p.id, p.seat); const was = peersRef.current.get(p.id); if (was) peersRef.current.set(p.id, { ...was, room: p.room }); roomCounts() },
          moves: (m) => engineRef.current?.movePeers(m),
          seat: (seat, by) => { engineRef.current?.setSeat(seat, by, me); if (by && by !== me) engineRef.current?.updatePeer(by, seat) },
          call: (room, state) => store.set((s) => {
            const calls = { ...s.calls }
            if (state) calls[room] = state
            else delete calls[room]
            return { calls }
          }),
          callRemoved: (room, reason) => {
            if (reason === 'stopped-listening') {
              if (call.state.listening) void call.leave()
              store.set({ listening: null })
              return
            }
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
        () => store.get().myStatus,
      )
      linkRef.current = link
      link.connect()
      // never hold the gate for long: walk alone if the live campus is not answering
      setTimeout(() => decide(null), 4000)
    })()
    return () => { alive = false; linkRef.current?.close(); linkRef.current = null; call.destroy() }
  }, [entry, me, store, call, applyWelcome, roomCounts, addChat, addPing])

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
        e.addMaker()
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
  const enterCall = useCallback(async (how: { start: false } | { start: true; visibility: 'public' | 'private'; invite: string[] }) => {
    const link = linkRef.current
    const s = store.get()
    if (!link || !s.roomId || busyRef.current) return
    busyRef.current = true
    setCallBusy(true)
    const r = how.start ? await link.startCall({ visibility: how.visibility, invite: how.invite }) : await link.joinCall()
    if (!r.ok) engine?.toast('error', r.reason)
    else {
      store.set({ inCall: r.grant.room, listening: null })
      await call.join(r.grant)
    }
    busyRef.current = false
    setCallBusy(false)
    engine?.focusCanvas()
  }, [store, call, engine])

  // overhear the meeting in the room you are in (public, or private and invited); stop when that changes
  const listenBusy = useRef(false)
  // a refused or failed listen is not retried until that meeting changes (no request loops)
  const listenRefused = useRef<string | null>(null)
  useEffect(() => {
    const sync = async () => {
      if (listenBusy.current || busyRef.current) return
      const s = store.get()
      const c = s.roomId ? s.calls[s.roomId] : undefined
      const want = s.online === 'online' && !s.inCall && !!c && (c.visibility === 'public' || c.invited.includes(s.me.id)) ? s.roomId : null
      const key = want && c ? `${want}:${c.startedAt}:${c.invited.length}` : null
      if (want === s.listening || (key && key === listenRefused.current)) return
      listenBusy.current = true
      try {
        if (s.listening && call.state.listening) await call.leave()
        store.set({ listening: null })
        if (want && linkRef.current) {
          const r = await linkRef.current.listen()
          const now = store.get()
          if (r.ok && !now.inCall && now.roomId === want) { store.set({ listening: want }); await call.join(r.grant) }
          else if (!r.ok) listenRefused.current = key
        }
      } finally { listenBusy.current = false }
      // the world may have moved on while we waited
      if (!busyRef.current) queueMicrotask(() => void sync())
    }
    void sync()
    const off = store.subscribe(() => void sync())
    return () => { off() }
  }, [store, call])
  // the sound toggle covers meetings you overhear and calls
  useEffect(() => {
    const apply = () => call.setVolume(soundPrefs().muted ? 0 : 1)
    apply()
    return subscribeSound(apply)
  }, [call])

  const people = useCallback(() => [...peersRef.current.values()], [])
  const confirmInvite = useCallback(async (ids: string[]) => {
    const mode = invite
    setInvite(null)
    setSurfaces((v) => v.filter((x) => x !== 'invite'))
    if (mode === 'start') await enterCall({ start: true, visibility: 'private', invite: ids })
    else if (ids.length) {
      const r = await linkRef.current?.invite(ids)
      if (r && !r.ok) engine?.toast('error', r.reason)
      else engine?.toast('info', ids.length === 1 ? 'Invited 1 person.' : `Invited ${ids.length} people.`)
    }
  }, [invite, enterCall, engine])

  // ---------- profile and role ----------
  const applyTicket = useCallback(async (res: Response): Promise<string | null> => {
    const body = (await res.json().catch(() => ({}))) as { ticket?: string; reason?: string }
    if (!res.ok || !body.ticket) return body.reason ?? 'That did not save. Try again.'
    const r = await linkRef.current?.refreshProfile(body.ticket)
    if (r && !r.ok) return 'Saved, but the campus did not update yet. It will on your next visit.'
    const you = r?.you
    const prev = store.get().me
    const next = you ? { id: you.id, name: you.name, avatar: you.avatar, role: you.role } : prev
    store.set({ me: next })
    if (next.avatar !== prev.avatar) await engine?.setMyAvatar(sheetOf(next.avatar))
    return null
  }, [store, engine])
  const saveProfile = useCallback(async (name: string, avatar: number) => {
    const err = await applyTicket(await fetch('/api/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, avatar }) }))
    if (!err) { engine?.toast('info', 'Profile updated. Everyone sees the change now.'); play('chime') }
    return err
  }, [applyTicket, engine])
  const setRole = useCallback(async (role: Role) => {
    const err = await applyTicket(await fetch('/api/dev/role', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role }) }))
    engine?.toast(err ? 'error' : 'info', err ?? `You are now a${role === 'admin' ? 'n admin' : role === 'moderator' ? ' moderator' : ' member'} (development).`)
  }, [applyTicket, engine])

  // ---------- room music and chat ----------
  const saveMusic = useCallback(async (urls: string[] | null) => {
    const s = store.get()
    if (!s.roomId || !linkRef.current) return 'Walk into a room first.'
    const r = await linkRef.current.setMusic(s.roomId, urls)
    if (!r.ok) return r.reason
    store.set((x) => { const music = { ...x.music }; if (r.music) music[s.roomId!] = r.music; else delete music[s.roomId!]; return { music, musicOff: false } })
    return null
  }, [store])
  const musicMeta = useCallback((m: MusicMeta) => linkRef.current?.musicMeta(m), [])
  const peopleActions = useMemo<PeopleActions>(() => ({
    onWave: async (id) => { const r = await (linkRef.current?.wave(id) ?? Promise.resolve({ ok: false as const, reason: 'You are offline.' })); if (r.ok) play('tap'); return r.ok ? null : r.reason },
    onInvite: async (id) => { const r = await (linkRef.current?.invite([id]) ?? Promise.resolve({ ok: false as const, reason: 'You are offline.' })); return r.ok ? null : r.reason },
    onWalk: (id) => { store.set({ chatOpen: false }); engine?.walkToPeer(id); engine?.focusCanvas() },
    onStatus: (status) => {
      store.set({ myStatus: status })
      try { localStorage.setItem(STATUS_KEY, status) } catch { /* private mode */ }
      void linkRef.current?.setStatus(status)
    },
    roomName: (id) => (id ? engine?.map.roomsById.get(id)?.name ?? null : null),
  }), [store, engine])
  const sendChat = useCallback(async (channel: ChatChannel, text: string) => {
    const r = await (linkRef.current?.sendChat(channel, text) ?? Promise.resolve({ ok: false as const, reason: 'You are offline.' }))
    if (!r.ok) return r.reason
    addChat(r.message)
    return null
  }, [addChat])
  const leaveCall = useCallback(() => {
    linkRef.current?.leaveCall()
    void call.leave()
    store.set({ inCall: null })
    engine?.focusCanvas()
  }, [call, store, engine])
  // if the media connection drops on its own, leave the call on the server too
  useEffect(() => call.subscribe(() => {
    if (call.state.status === 'idle' && store.get().inCall && !busyRef.current) { linkRef.current?.leaveCall(); store.set({ inCall: null }) }
    if (call.state.status === 'idle' && store.get().listening && !listenBusy.current) store.set({ listening: null })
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
  const modalOpen = surfaces.some((x) => MODALS.includes(x))
  useEffect(() => { store.set({ inputLocked: modalOpen }) }, [modalOpen, store])
  useEffect(() => { if (modalOpen) engine?.stopAll() }, [modalOpen, engine])

  const open = useCallback((s: Surface) => setSurfaces((v) => [...v.filter((x) => x !== s), s]), [])
  const close = useCallback((s: Surface) => {
    setSurfaces((v) => v.filter((x) => x !== s))
    if (s === 'invite') setInvite(null)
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
          <i />{myName}
        </div>

        {status === 'ready' && engine && (
          <>
            <TopBar store={store} dev={identity.kind === 'development'} onSearch={() => open('palette')} onHelp={() => open('help')} onClearSpawn={() => setSpawnSeat(null)} onEditProfile={() => open('profile')} onRole={(r) => void setRole(r)} />
            <RoomBanner store={store} engine={engine} />
            <CallStage call={call} store={store} />
            <RouteChip store={store} engine={engine} />
            <NoticeToast store={store} />
            <SeatPrompt store={store} engine={engine} onSetSpawn={setSpawnSeat} />
            <CallPrompt store={store} busy={callBusy} onStart={() => void enterCall({ start: true, visibility: 'public', invite: [] })} onStartPrivate={() => { setInvite('start'); open('invite') }} onJoin={() => void enterCall({ start: false })} />
            <CallControls call={call} store={store} onLeave={leaveCall} onInvite={() => { setInvite('add'); open('invite') }} />
            <RoomMusic store={store} canEdit={canSetMusic(myRole)} onEdit={() => open('music')} onMeta={musicMeta} />
            <ChatLayer store={store} onSend={sendChat} people={peopleActions} />
            <MakerCard store={store} />
            <Pings store={store} onWave={peopleActions.onWave} roomName={peopleActions.roomName}
              onWalkTo={(id) => { engine.walkToPeer(id); engine.focusCanvas() }}
              onWalkToRoom={(room) => { engine.walkToRoom(room); engine.focusCanvas() }} />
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
            <AnimatePresence>
              {surfaces.includes('profile') && <EditProfile key="profile" store={store} onClose={() => close('profile')} onSave={saveProfile} />}
            </AnimatePresence>
            <AnimatePresence>
              {surfaces.includes('music') && <MusicEditor key="music" store={store} onClose={() => close('music')} onSave={saveMusic} />}
            </AnimatePresence>
            <AnimatePresence>
              {surfaces.includes('invite') && invite && (
                <InvitePicker
                  key={'invite:' + invite}
                  people={people().filter((p) => invite === 'start' || !(store.get().inCall && store.get().calls[store.get().inCall!]?.invited.includes(p.id)))}
                  title={invite === 'start' ? 'Start a private meeting' : 'Invite to this meeting'}
                  hint={invite === 'start' ? 'Only the people you pick can hear or join. Anyone else in the room sees that a private meeting is on.' : 'They can hear the meeting as soon as they walk into this room, and join it.'}
                  confirm={invite === 'start' ? 'Start private meeting' : 'Invite'}
                  onConfirm={(ids) => void confirmInvite(ids)}
                  onClose={() => close('invite')}
                />
              )}
            </AnimatePresence>
          </>
        )}
        <StateScreen store={store} />
        <div className="sr-only" aria-live="polite" aria-atomic="true">{announce}</div>
      </main>
    </MotionConfig>
  )
}

function ChatLayer({ store, onSend, people }: { store: ReturnType<typeof createStore<WorldUI>>; onSend: (c: ChatChannel, t: string) => Promise<string | null>; people: PeopleActions }) {
  const open = useStore(store, (x) => x.chatOpen)
  return <AnimatePresence>{open && <ChatPanel key="chat" store={store} onSend={onSend} people={people} onClose={() => store.set({ chatOpen: false })} />}</AnimatePresence>
}
