'use client'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff, Phone, MonitorX, Lock, Maximize2, Minimize2, MessageSquare, UserPlus, Headphones } from 'lucide-react'
import type { Track } from 'livekit-client'
import { DUR, EASE, DIST, STAGGER } from '@huddle/ui/motion'
import { canStartPrivate } from '@huddle/protocol'
import type { CallController, Tile } from '@/lib/call'
import { useStore, type Store, type WorldUI } from '@/lib/store'

type S = Store<WorldUI>

const pop = {
  initial: { opacity: 0, y: DIST.base, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } },
  exit: { opacity: 0, y: DIST.swap, scale: 0.98, transition: { duration: DUR.close, ease: EASE.smoothOut } },
}

export const useCall = (c: CallController) => useSyncExternalStore(c.subscribe, () => c.state, () => c.state)

/** the first frame of an avatar sheet (32×40 cells, 4 columns), cropped to a circle of any size */
export const faceStyle = (sheet: string, size: number) => ({
  width: size, height: size, backgroundImage: `url(${sheet})`,
  backgroundSize: `${(128 * size) / 34}px auto`, backgroundPosition: `${(1 * size) / 34}px ${(-1 * size) / 34}px`,
})
const face = (avatar: number, size: number) => <span aria-hidden="true" className="profile-face" style={faceStyle(`/avatars/v2/sheets/${avatar}.png`, size)} />

/**
 * In a room: start a call (admins and moderators can make it private), or see who is on the
 * running one and join. A public meeting is heard by anyone in the room; a private one only by
 * the people invited.
 */
export function CallPrompt({ store, busy, onStart, onStartPrivate, onJoin }: { store: S; busy: boolean; onStart: () => void; onStartPrivate: () => void; onJoin: () => void }) {
  const roomId = useStore(store, (s) => s.roomId)
  const roomName = useStore(store, (s) => s.roomName)
  const call = useStore(store, (s) => (s.roomId ? s.calls[s.roomId] ?? null : null))
  const inCall = useStore(store, (s) => s.inCall)
  const online = useStore(store, (s) => s.online)
  const me = useStore(store, (s) => s.me)
  const listening = useStore(store, (s) => !!s.listening && s.listening === s.roomId)
  const show = !!roomId && !inCall && online === 'online'
  const n = call?.participants.length ?? 0
  const priv = call?.visibility === 'private'
  const invited = !!call && (!priv || call.invited.includes(me.id))
  const key = !call ? 'start' : !invited ? 'locked' : 'join'
  const names = call ? `${call.participants.slice(0, 2).map((p) => p.name).join(', ')}${n > 2 ? ` and ${n - 2} more` : ''}` : ''
  return (
    <div className="hud call-prompt-wrap">
      <AnimatePresence mode="wait">
        {show && (
          <motion.div key={key + ':' + roomId} {...pop} className="call-prompt" data-testid="call-prompt" data-private={priv || undefined}>
            {call ? (
              <>
                <span className="call-faces" aria-hidden="true">
                  {call.participants.slice(0, 4).map((p, i) => (
                    <motion.span key={p.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1, transition: { duration: DUR.reveal, ease: EASE.bounce, delay: i * STAGGER } }}>
                      {face(p.avatar, 28)}
                    </motion.span>
                  ))}
                </span>
                <span className="call-prompt-text">
                  <b>{priv && <Lock size={13} aria-label="Private" className="call-lock" />}{priv ? (invited ? 'Private meeting · you’re invited' : 'Private meeting') : `${n} on the call`}</b>
                  <small>
                    {!invited ? `${n} ${n === 1 ? 'person' : 'people'} · invite only` : listening ? <><Headphones size={12} aria-hidden="true" /> You can hear it · {names}</> : names}
                  </small>
                </span>
                {invited && (
                  <button className="btn btn-accent" onClick={onJoin} disabled={busy} data-testid="call-join" data-sfx="open">
                    <Phone size={16} aria-hidden="true" /> Join
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="call-prompt-text"><b>{roomName}</b><small>Nobody is on a call here</small></span>
                {canStartPrivate(me.role) && (
                  <button className="btn btn-ghost" onClick={onStartPrivate} disabled={busy} data-testid="call-start-private" title="Only the people you invite can hear or join">
                    <Lock size={15} aria-hidden="true" /> Private
                  </button>
                )}
                <button className="btn btn-accent" onClick={onStart} disabled={busy} data-testid="call-start" data-sfx="open">
                  <Phone size={16} aria-hidden="true" /> Start a call
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function VideoView({ track, mirror }: { track: Track; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    track.attach(el)
    return () => { track.detach(el) }
  }, [track])
  return <video ref={ref} muted playsInline autoPlay className="tile-video" style={mirror ? { transform: 'scaleX(-1)' } : undefined} />
}

function TileView({ t, avatar }: { t: Tile; avatar: number | undefined }) {
  return (
    <motion.figure
      layout
      className="tile"
      data-speaking={t.speaking || undefined}
      data-testid="call-tile"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
    >
      {t.camera ? <VideoView track={t.camera} mirror={t.local} /> : <div className="tile-face">{avatar != null ? face(avatar, 56) : null}</div>}
      <figcaption className="tile-name">
        {!t.mic && <MicOff size={12} aria-label="Muted" />}
        {t.speaking && <span className="speak-bars" aria-label="Speaking"><i /><i /><i /></span>}
        {t.local ? `${t.name} (you)` : t.name}
      </figcaption>
    </motion.figure>
  )
}

/**
 * Video strip along the top while you are on a call; a shared screen gets its own wide tile.
 * Full screen turns the strip into a grid that fills the window (the campus keeps running behind).
 */
export function CallStage({ call, store }: { call: CallController; store: S }) {
  const v = useCall(call)
  const full = useStore(store, (s) => s.callFull)
  const room = useStore(store, (s) => (s.inCall ? s.calls[s.inCall] ?? null : null))
  const roomName = useStore(store, (s) => s.roomName)
  const avatars = new Map(room?.participants.map((p) => [p.id, p.avatar]))
  const on = v.status !== 'idle' && !v.listening
  useEffect(() => { if (!on && full) store.set({ callFull: false }) }, [on, full, store])
  useEffect(() => {
    if (!full) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); store.set({ callFull: false }) } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [full, store])
  if (!on) return null
  const screens = v.tiles.filter((t) => t.screen)
  const cols = Math.ceil(Math.sqrt(v.tiles.length + screens.length))
  return (
    <>
      <AnimatePresence>
        {full && (
          <motion.div
            key="full"
            className="call-full"
            data-testid="call-full"
            role="region"
            aria-label="Call, full screen"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1, transition: { duration: DUR.panel, ease: EASE.smoothOut } }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: DUR.panelClose, ease: EASE.smoothOut } }}
          >
            <div className="call-full-head">
              <b>{room?.visibility === 'private' && <Lock size={14} aria-label="Private" className="call-lock" />}{roomName}</b>
              <span>{v.tiles.length} on the call</span>
              <button className="icon-btn" onClick={() => store.set({ callFull: false })} aria-label="Exit full screen" title="Exit full screen (Esc)" data-testid="call-full-exit"><Minimize2 size={18} /></button>
            </div>
            <div className="call-grid" style={{ ['--cols' as string]: String(cols) }}>
              {screens.map((t) => (
                <figure key={'s:' + t.id} className="tile tile-screen">
                  <VideoView track={t.screen!} />
                  <figcaption className="tile-name">{t.local ? 'Your screen' : `${t.name}’s screen`}</figcaption>
                </figure>
              ))}
              <AnimatePresence initial={false}>
                {v.tiles.map((t) => <TileView key={t.id} t={t} avatar={avatars.get(t.id)} />)}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {!full && (
        <div className="hud call-stage" data-testid="call-stage" aria-label="Call">
          {screens.map((t) => (
            <motion.figure key={'s:' + t.id} className="tile tile-screen" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }}>
              <VideoView track={t.screen!} />
              <figcaption className="tile-name">{t.local ? 'Your screen' : `${t.name}’s screen`}</figcaption>
            </motion.figure>
          ))}
          <AnimatePresence initial={false}>
            {v.tiles.map((t) => <TileView key={t.id} t={t} avatar={avatars.get(t.id)} />)}
          </AnimatePresence>
          {v.status !== 'connected' && <div className="call-status">{v.status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}</div>}
        </div>
      )}
    </>
  )
}

/** Microphone, camera, screen and leave. Everything starts off. */
export function CallControls({ call, store, onLeave, onInvite }: { call: CallController; store: S; onLeave: () => void; onInvite: () => void }) {
  const v = useCall(call)
  const full = useStore(store, (s) => s.callFull)
  const chatOpen = useStore(store, (s) => s.chatOpen)
  const chatOnCall = useStore(store, (s) => s.chatChannel === 'call')
  const priv = useStore(store, (s) => (s.inCall ? s.calls[s.inCall]?.visibility === 'private' : false))
  return (
    <div className="hud call-controls-wrap">
      <AnimatePresence>
        {v.status !== 'idle' && !v.listening && (
          <motion.div {...pop} className="call-controls" role="toolbar" aria-label="Call controls" data-testid="call-controls">
            <button className="icon-btn call-btn" data-on={v.mic || undefined} aria-pressed={v.mic} onClick={() => void call.toggle('mic')} aria-label={v.mic ? 'Mute microphone' : 'Unmute microphone'} title={v.mic ? 'Mute' : 'Unmute'} data-testid="call-mic">
              <span className="icon-swap" key={v.mic ? 'on' : 'off'}>{v.mic ? <Mic size={20} /> : <MicOff size={20} />}</span>
            </button>
            <button className="icon-btn call-btn" data-on={v.camera || undefined} aria-pressed={v.camera} onClick={() => void call.toggle('camera')} aria-label={v.camera ? 'Turn camera off' : 'Turn camera on'} title={v.camera ? 'Camera off' : 'Camera on'} data-testid="call-camera">
              <span className="icon-swap" key={v.camera ? 'on' : 'off'}>{v.camera ? <Video size={20} /> : <VideoOff size={20} />}</span>
            </button>
            <button className="icon-btn call-btn hide-sm" data-on={v.screen || undefined} aria-pressed={v.screen} onClick={() => void call.toggle('screen')} aria-label={v.screen ? 'Stop sharing your screen' : 'Share your screen'} title={v.screen ? 'Stop sharing' : 'Share screen'}>
              <span className="icon-swap" key={v.screen ? 'on' : 'off'}>{v.screen ? <MonitorX size={20} /> : <MonitorUp size={20} />}</span>
            </button>
            <div className="dock-sep" aria-hidden="true" />
            {priv && (
              <button className="icon-btn call-btn" onClick={onInvite} aria-label="Invite people to this private meeting" title="Invite" data-testid="call-invite">
                <UserPlus size={20} />
              </button>
            )}
            <button className="icon-btn call-btn" data-on={(chatOpen && chatOnCall) || undefined} aria-pressed={chatOpen && chatOnCall} onClick={() => store.set((s) => (s.chatOpen && s.chatChannel === 'call' ? { chatOpen: false } : { chatOpen: true, chatChannel: 'call', chatUnread: 0 }))} aria-label={chatOpen && chatOnCall ? 'Close chat' : 'Open call chat'} title="Chat" data-testid="call-chat">
              <MessageSquare size={20} />
            </button>
            <button className="icon-btn call-btn" data-on={full || undefined} aria-pressed={full} onClick={() => store.set({ callFull: !full })} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen' : 'Full screen'} data-testid="call-fullscreen">
              <span className="icon-swap" key={full ? 'on' : 'off'}>{full ? <Minimize2 size={20} /> : <Maximize2 size={20} />}</span>
            </button>
            <button className="btn call-leave" onClick={onLeave} data-testid="call-leave" data-sfx="close">
              <PhoneOff size={16} aria-hidden="true" /> Leave
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {v.error && <motion.p {...pop} className="call-error" role="alert">{v.error}</motion.p>}
      </AnimatePresence>
    </div>
  )
}
