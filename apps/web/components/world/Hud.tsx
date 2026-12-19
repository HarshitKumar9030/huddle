'use client'
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Armchair, Crosshair, Footprints, Info, Keyboard, Map as MapIcon, Minus, Plus, Search, TriangleAlert, X, LayoutList, Volume2, VolumeX, MapPin, Check, MessageSquare } from 'lucide-react'
import { DUR, EASE, DIST, BLUR } from '@huddle/ui/motion'
import type { CampusEngine } from '@/lib/engine/engine'
import { useStore, type Store, type WorldUI } from '@/lib/store'
import type { Role } from '@huddle/protocol'
import { setSoundPrefs, play } from '@/lib/sfx'
import { useSoundPrefs } from '@/components/SoundLayer'
import { ThemeToggle } from '@/components/ThemeToggle'
import { site } from '@/lib/site'
import { ProfileMenu } from './ProfileMenu'

type S = Store<WorldUI>

const toast = {
  initial: { opacity: 0, y: DIST.base, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } },
  exit: { opacity: 0, y: -DIST.swap, transition: { duration: DUR.toastClose, ease: EASE.smoothOut } },
}
const pop = {
  initial: { opacity: 0, y: DIST.base, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } },
  exit: { opacity: 0, y: DIST.swap, scale: 0.98, transition: { duration: DUR.close, ease: EASE.smoothOut } },
}

export function TextSwap({ name, className = 'place-zone' }: { name: string; className?: string }) {
  // text swap: 150 ms, 4 px, 2 px blur, symmetric
  return (
    <span style={{ display: 'grid' }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={name}
          className={className}
          initial={{ opacity: 0, y: DIST.swap, filter: `blur(${BLUR.swap}px)` }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -DIST.swap, filter: `blur(${BLUR.swap}px)` }}
          transition={{ duration: DUR.swap, ease: EASE.inOut }}
          style={{ gridArea: '1 / 1' }}
        >
          {name}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export function TopBar({ store, dev, onSearch, onHelp, onClearSpawn, onEditProfile, onRole }: { store: S; dev: boolean; onSearch: () => void; onHelp: () => void; onClearSpawn: () => void; onEditProfile: () => void; onRole: (r: Role) => void }) {
  const me = useStore(store, (s) => s.me)
  const zoneName = useStore(store, (s) => s.zoneName)
  const capacity = useStore(store, (s) => s.roomCapacity)
  const roomId = useStore(store, (s) => s.roomId)
  const here = useStore(store, (s) => (s.roomId ? (s.roomPeople[s.roomId] ?? 0) + 1 : 1))
  const online = useStore(store, (s) => s.online)
  const spawnSeat = useStore(store, (s) => s.spawnSeat)
  return (
    <div className="hud hud-top">
      <div className="place" data-testid="place-pill">
        <div className="place-text">
          <span className="sr-only">{site.org}, </span>
          <TextSwap name={zoneName} />
        </div>
        <AnimatePresence initial={false}>
          {roomId && (
            <motion.span
              key={roomId}
              className="place-cap"
              title="Occupancy counts everyone, staff included"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1, transition: { duration: DUR.reveal, ease: EASE.bounce } }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
            >
              <TextSwap name={capacity ? `${here} of ${capacity} here` : `${here} here`} className="place-cap-v" />
            </motion.span>
          )}
        </AnimatePresence>
        {online === 'offline' && <span className="place-cap" data-testid="offline-chip" title="The live campus is not reachable; you are walking alone">Offline</span>}
      </div>
      <button className="search-trigger" onClick={onSearch} aria-label="Search places and commands" data-testid="search-trigger">
        <Search size={18} aria-hidden="true" />
        <span>Search places</span>
        <kbd>/</kbd>
      </button>
      <ProfileMenu me={me} dev={dev} onHelp={onHelp} spawnSeat={spawnSeat} onClearSpawn={onClearSpawn} onEditProfile={onEditProfile} onRole={onRole} />
    </div>
  )
}

export function RouteChip({ store, engine }: { store: S; engine: CampusEngine }) {
  const routing = useStore(store, (s) => s.routing)
  return (
    <div className="hud" style={{ left: 0, right: 0, top: 'calc(max(12px, env(safe-area-inset-top)) + 64px)', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <AnimatePresence>
        {routing && (
          <motion.div {...pop} className="notice" style={{ position: 'static', transform: 'none', pointerEvents: 'auto', paddingRight: 6 }} data-testid="route-chip">
            <Footprints size={16} aria-hidden="true" />
            <span>Walking to {routing.label === 'destination' ? 'your destination' : routing.label}</span>
            <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => engine.stopAll()} aria-label="Stop walking">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function NoticeToast({ store }: { store: S }) {
  const notice = useStore(store, (s) => s.notice)
  const routing = useStore(store, (s) => !!s.routing)
  const [visible, setVisible] = useState<typeof notice>(null)
  useEffect(() => {
    if (!notice) return
    setVisible(notice)
    const t = setTimeout(() => setVisible((v) => (v?.id === notice.id ? null : v)), notice.kind === 'error' ? 3200 : 2600)
    return () => clearTimeout(t)
  }, [notice])
  return (
    <div className="hud" style={{ left: 0, right: 0, top: `calc(max(12px, env(safe-area-inset-top)) + ${routing ? 118 : 64}px)`, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <AnimatePresence>
        {visible && (
          <motion.div key={visible.id} {...toast} className="notice" data-kind={visible.kind} role={visible.kind === 'error' ? 'alert' : 'status'} style={{ position: 'static', transform: 'none' }} data-testid="notice">
            {visible.kind === 'error' ? <TriangleAlert size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}
            {visible.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function SeatPrompt({ store, engine, onSetSpawn }: { store: S; engine: CampusEngine; onSetSpawn: (s: { id: string; label: string } | null) => void }) {
  const seat = useStore(store, (s) => s.seatPrompt)
  const sitting = useStore(store, (s) => s.sitting)
  const spawnId = useStore(store, (s) => s.spawnSeat?.id ?? null)
  const inCall = useStore(store, (s) => !!s.inCall)
  const roomId = useStore(store, (s) => s.roomId)
  const online = useStore(store, (s) => s.online)
  const lift = inCall || (!!roomId && online === 'online') ? 64 : 0
  const show = sitting ?? seat
  return (
    <div className="hud" style={{ left: 0, right: 0, bottom: `calc(max(14px, env(safe-area-inset-bottom)) + ${70 + lift}px)`, display: 'flex', justifyContent: 'center', pointerEvents: 'none', transition: 'bottom var(--duration-open) var(--ease-smooth-out)' }}>
      <AnimatePresence mode="wait">
        {show && (
          <motion.div key={(sitting ? 's:' : 'p:') + show.id} {...pop} className="prompt" style={{ position: 'static', transform: 'none', pointerEvents: 'auto' }} data-testid="seat-prompt">
            <span>{sitting ? <>Sitting at <b>{show.label}</b></> : show.label}</span>
            {sitting && (
              <button
                className="btn btn-ghost spawn-btn"
                aria-pressed={spawnId === sitting.id}
                onClick={() => { onSetSpawn(spawnId === sitting.id ? null : sitting); engine.focusCanvas() }}
                title={spawnId === sitting.id ? 'You start here. Click to start at the gate instead.' : 'Start at this seat when you enter the campus'}
                data-testid="spawn-toggle"
              >
                <span className="icon-swap" key={spawnId === sitting.id ? 'on' : 'off'}>{spawnId === sitting.id ? <Check size={16} aria-hidden="true" /> : <MapPin size={16} aria-hidden="true" />}</span>
                {spawnId === sitting.id ? 'Your start seat' : 'Start here next time'}
              </button>
            )}
            <button className="btn btn-accent" onClick={() => { engine.toggleSit(); engine.focusCanvas() }}>
              {sitting ? 'Stand up' : 'Sit'} <kbd>E</kbd>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export type SideView = 'places' | 'map' | null

function ChatButton({ store }: { store: S }) {
  const open = useStore(store, (s) => s.chatOpen)
  const unread = useStore(store, (s) => s.chatUnread)
  return (
    <button className="icon-btn chat-btn" aria-pressed={open} onClick={() => store.set((s) => ({ chatOpen: !s.chatOpen, chatUnread: 0 }))} data-sfx={open ? 'close' : 'open'} aria-label={open ? 'Close chat' : unread ? `Chat, ${unread} new` : 'Chat'} title="Chat" data-testid="chat-toggle">
      <MessageSquare size={20} />
      <AnimatePresence>
        {unread > 0 && !open && (
          <motion.span className="chat-badge" key="b" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1, transition: { duration: DUR.reveal, ease: EASE.bounce } }} exit={{ opacity: 0, transition: { duration: DUR.close } }} data-testid="chat-unread">
            {unread > 9 ? '9+' : unread}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  )
}

export function Dock({ store, engine, view, onView, onHelp }: { store: S; engine: CampusEngine; view: SideView; onView: (v: SideView) => void; onHelp: () => void }) {
  const zoom = useStore(store, (s) => s.zoom)
  const sitting = useStore(store, (s) => !!s.sitting)
  const sound = useSoundPrefs()
  const refocus = () => engine.focusCanvas()
  return (
    <nav className="hud dock" aria-label="World controls">
      <button className="icon-btn" onClick={() => { engine.recenter(); refocus() }} data-sfx="tap" aria-label="Recenter on me (C)" title="Recenter (C)"><Crosshair size={20} /></button>
      <div className="dock-sep" aria-hidden="true" />
      <button className="icon-btn" onClick={() => { engine.zoomBy(-1); refocus() }} aria-label="Zoom out (−)" title="Zoom out (−)" disabled={zoom <= 0.5}><Minus size={20} /></button>
      <span className="dock-zoom" aria-live="polite" aria-label={`Zoom ${zoom} times`}><TextSwap name={`${zoom}×`} className="dock-zoom-v" /></span>
      <button className="icon-btn" onClick={() => { engine.zoomBy(1); refocus() }} aria-label="Zoom in (+)" title="Zoom in (+)" disabled={zoom >= 3}><Plus size={20} /></button>
      <div className="dock-sep" aria-hidden="true" />
      <button className="icon-btn" aria-pressed={sitting} onClick={() => { engine.toggleSit(); refocus() }} aria-label={sitting ? 'Stand up (E)' : 'Sit on the nearest seat (E)'} title={sitting ? 'Stand up (E)' : 'Sit (E)'}><Armchair size={20} /></button>
      <ChatButton store={store} />
      <div className="dock-seg" role="group" aria-label="Side panel">
        {([['places', 'Places directory (P)', 'Places (P)', <LayoutList key="i" size={20} />], ['map', 'Minimap (M)', 'Map (M)', <MapIcon key="i" size={20} />]] as const).map(([v, label, title, icon]) => (
          <button
            key={v}
            className="icon-btn seg-btn"
            aria-pressed={view === v}
            onClick={() => { onView(view === v ? null : v); if (v === 'map') refocus() }}
            data-sfx="switch"
            aria-label={label}
            title={title}
            data-testid={v === 'places' ? 'places-toggle' : 'minimap-toggle'}
          >
            {view === v && <motion.span layoutId="dock-seg-pill" className="seg-pill" transition={{ duration: DUR.open, ease: EASE.smoothOut }} />}
            <span className="seg-icon">{icon}</span>
          </button>
        ))}
      </div>
      <button
        className="icon-btn plain"
        aria-pressed={!sound.muted}
        onClick={() => { const m = !sound.muted; setSoundPrefs({ muted: m }); if (!m) play('switch'); refocus() }}
        aria-label={sound.muted ? 'Turn sound on' : 'Mute sound'}
        title={sound.muted ? 'Sound off' : 'Sound on'}
        data-testid="sound-toggle"
      >
        <span className="icon-swap" key={sound.muted ? 'off' : 'on'}>{sound.muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</span>
      </button>
      <ThemeToggle onToggled={refocus} />
      <button className="icon-btn hide-sm" onClick={onHelp} aria-label="Keyboard shortcuts (?)" title="Shortcuts (?)"><Keyboard size={20} /></button>
    </nav>
  )
}
