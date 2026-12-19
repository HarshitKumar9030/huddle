'use client'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff, Phone, MonitorX } from 'lucide-react'
import type { Track } from 'livekit-client'
import { DUR, EASE, DIST, STAGGER } from '@huddle/ui/motion'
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

/** In a room: start a call, or see who is on the running one and join. */
export function CallPrompt({ store, busy, onStartOrJoin }: { store: S; busy: boolean; onStartOrJoin: () => void }) {
  const roomId = useStore(store, (s) => s.roomId)
  const roomName = useStore(store, (s) => s.roomName)
  const call = useStore(store, (s) => (s.roomId ? s.calls[s.roomId] ?? null : null))
  const inCall = useStore(store, (s) => s.inCall)
  const online = useStore(store, (s) => s.online)
  const show = !!roomId && !inCall && online === 'online'
  const n = call?.participants.length ?? 0
  return (
    <div className="hud call-prompt-wrap">
      <AnimatePresence mode="wait">
        {show && (
          <motion.div key={(call ? 'join:' : 'start:') + roomId} {...pop} className="call-prompt" data-testid="call-prompt">
            {call ? (
              <>
                <span className="call-faces" aria-hidden="true">
                  {call.participants.slice(0, 4).map((p, i) => (
                    <motion.span key={p.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1, transition: { duration: DUR.reveal, ease: EASE.bounce, delay: i * STAGGER } }}>
                      {face(p.avatar, 28)}
                    </motion.span>
                  ))}
                </span>
                <span className="call-prompt-text"><b>{n} on the call</b><small>{call.participants.slice(0, 2).map((p) => p.name).join(', ')}{n > 2 ? ` and ${n - 2} more` : ''}</small></span>
                <button className="btn btn-accent" onClick={onStartOrJoin} disabled={busy} data-testid="call-join" data-sfx="open">
                  <Phone size={16} aria-hidden="true" /> Join
                </button>
              </>
            ) : (
              <>
                <span className="call-prompt-text"><b>{roomName}</b><small>Nobody is on a call here</small></span>
                <button className="btn btn-accent" onClick={onStartOrJoin} disabled={busy} data-testid="call-start" data-sfx="open">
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

/** Video strip along the top while you are on a call; a shared screen gets its own wide tile. */
export function CallStage({ call, store }: { call: CallController; store: S }) {
  const v = useCall(call)
  const room = useStore(store, (s) => (s.inCall ? s.calls[s.inCall] ?? null : null))
  const avatars = new Map(room?.participants.map((p) => [p.id, p.avatar]))
  if (v.status === 'idle') return null
  const screens = v.tiles.filter((t) => t.screen)
  return (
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
  )
}

/** Microphone, camera, screen and leave. Everything starts off. */
export function CallControls({ call, onLeave }: { call: CallController; onLeave: () => void }) {
  const v = useCall(call)
  return (
    <div className="hud call-controls-wrap">
      <AnimatePresence>
        {v.status !== 'idle' && (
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
