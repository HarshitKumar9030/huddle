'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Music2, Pause, Play, Send, Settings2, Shuffle, X, Check, Lock, Hand, UserPlus, Footprints, Plus, Trash2, ArrowUpRight } from 'lucide-react'
import { DUR, EASE, DIST, SCALE } from '@huddle/ui/motion'
import { parseMusicUrl, MUSIC_MAX, type ChatChannel, type Music, type MusicItem, type MusicMeta, type Status } from '@huddle/protocol'
import { useStore, type Store, type WorldUI, type Person, type Ping } from '@/lib/store'
import { RoomMusicPlayer } from './MusicPlayer'
import { siYoutube, siSpotify } from 'simple-icons'
import { BrandIcon } from '@/components/BrandIcon'
import { MAKER } from '@/lib/engine/maker'
import { soundPrefs, subscribeSound } from '@/lib/sfx'
import { faceStyle } from './Call'

type S = Store<WorldUI>
export type { Person }

const AVATARS = 340
const PAGE = 24
export const sheetOf = (avatar: number) => `/avatars/v2/sheets/${avatar}.png`
const Face = ({ avatar, size }: { avatar: number; size: number }) => <span aria-hidden="true" className="profile-face" style={faceStyle(sheetOf(avatar), size)} />

const dialogMotion = {
  initial: { opacity: 0, scale: SCALE.open, x: '-50%', y: '-50%' },
  animate: { opacity: 1, scale: 1, x: '-50%', y: '-50%', transition: { duration: DUR.open, ease: EASE.smoothOut } },
  exit: { opacity: 0, scale: SCALE.open, x: '-50%', y: '-50%', transition: { duration: DUR.close, ease: EASE.smoothOut } },
}
function Scrim({ onClose }: { onClose: () => void }) {
  return <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }} exit={{ opacity: 0, transition: { duration: DUR.close, ease: EASE.smoothOut } }} />
}

// ---------------------------------------------------------------- Edit profile
export function EditProfile({ store, onClose, onSave }: { store: S; onClose: () => void; onSave: (name: string, avatar: number) => Promise<string | null> }) {
  const me = useStore(store, (s) => s.me)
  const [name, setName] = useState(me.name)
  const [avatar, setAvatar] = useState(me.avatar)
  const [page, setPage] = useState(Math.floor(me.avatar / PAGE))
  const [dir, setDir] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.select() }, [])
  const pages = Math.ceil(AVATARS / PAGE)
  const turn = (d: number) => { setDir(d); setPage((p) => (p + d + pages) % pages) }
  const trimmed = name.trim()
  const valid = trimmed.length >= 2 && trimmed.length <= 32
  const changed = trimmed !== me.name || avatar !== me.avatar
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    if (!changed) { onClose(); return }
    setBusy(true)
    const err = await onSave(trimmed, avatar)
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }
  return (
    <>
      <Scrim onClose={onClose} />
      <motion.form {...dialogMotion} className="help edit-profile" role="dialog" aria-modal="true" aria-labelledby="ep-title" onSubmit={save} data-testid="edit-profile">
        <div className="ep-head">
          <h2 id="ep-title">Edit profile</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="ep-me">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={avatar} className="ep-preview" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1, transition: { duration: DUR.reveal, ease: EASE.bounce } }} exit={{ opacity: 0, transition: { duration: DUR.close } }}>
              <span className="ep-sprite" style={{ backgroundImage: `url(${sheetOf(avatar)})` }} />
            </motion.span>
          </AnimatePresence>
          <label className="ep-field">
            <span>Display name</span>
            <input ref={input} value={name} onChange={(e) => { setName(e.target.value); setError(null) }} maxLength={32} autoComplete="nickname" spellCheck={false} data-testid="ep-name" aria-invalid={!valid || undefined} />
            <small>{valid ? 'Everyone on campus sees this above your avatar.' : 'Use 2 to 32 characters.'}</small>
          </label>
        </div>
        <div className="ep-grid-head">
          <span>Avatar</span>
          <div className="ep-pager">
            <button type="button" className="icon-btn" onClick={() => { const a = Math.floor(Math.random() * AVATARS); setAvatar(a); setDir(1); setPage(Math.floor(a / PAGE)) }} aria-label="Pick a random avatar" title="Random"><Shuffle size={16} /></button>
            <button type="button" className="icon-btn" onClick={() => turn(-1)} aria-label="Previous avatars"><ChevronLeft size={18} /></button>
            <span className="ep-page">{page + 1} / {pages}</span>
            <button type="button" className="icon-btn" onClick={() => turn(1)} aria-label="More avatars"><ChevronRight size={18} /></button>
          </div>
        </div>
        <div className="ep-grid-clip">
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={page}
              className="ep-grid"
              role="radiogroup"
              aria-label="Avatars"
              custom={dir}
              initial={{ opacity: 0, x: dir * DIST.base * 4 }}
              animate={{ opacity: 1, x: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
              exit={{ opacity: 0, x: -dir * DIST.base * 4, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
            >
              {Array.from({ length: Math.min(PAGE, AVATARS - page * PAGE) }, (_, i) => page * PAGE + i).map((a) => (
                <button type="button" key={a} role="radio" aria-checked={a === avatar} aria-label={`Avatar ${a + 1}`} className="ep-pick" onClick={() => setAvatar(a)} data-testid="ep-avatar">
                  <Face avatar={a} size={40} />
                </button>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
        {error && <p className="call-error" role="alert">{error}</p>}
        <div className="ep-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-accent" disabled={!valid || busy} data-testid="ep-save">{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </motion.form>
    </>
  )
}

// ---------------------------------------------------------------- invite picker
export function InvitePicker({ people, title, hint, confirm, preselect = [], onConfirm, onClose }: {
  people: Person[]; title: string; hint: string; confirm: string; preselect?: string[]
  onConfirm: (ids: string[]) => void; onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState(() => new Set(preselect))
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return people.filter((p) => !t || p.name.toLowerCase().includes(t)).sort((a, b) => Number(b.role !== 'member') - Number(a.role !== 'member') || a.name.localeCompare(b.name))
  }, [people, q])
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return (
    <>
      <Scrim onClose={onClose} />
      <motion.div {...dialogMotion} className="help invite" role="dialog" aria-modal="true" aria-labelledby="inv-title" data-testid="invite-picker">
        <div className="ep-head">
          <h2 id="inv-title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <p>{hint}</p>
        <input ref={input} className="invite-search" placeholder="Search people on campus" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
        <ul className="invite-list">
          {shown.length === 0 && <li className="invite-empty">{people.length ? 'Nobody matches that name.' : 'Nobody else is on campus right now. You can invite people once they arrive.'}</li>}
          {shown.map((p) => (
            <li key={p.id}>
              <button type="button" className="invite-row" role="checkbox" aria-checked={picked.has(p.id)} onClick={() => toggle(p.id)} data-testid="invite-row" data-person={p.id}>
                <Face avatar={p.avatar} size={32} />
                <span><b>{p.name}</b>{p.role !== 'member' && <small>{p.role === 'admin' ? 'Admin' : 'Moderator'}</small>}</span>
                <span className="invite-check" data-on={picked.has(p.id) || undefined}>{picked.has(p.id) && <Check size={14} />}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="ep-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-accent" onClick={() => onConfirm([...picked])} data-testid="invite-confirm">
            <Lock size={15} aria-hidden="true" /> {confirm}{picked.size ? ` · ${picked.size}` : ''}
          </button>
        </div>
      </motion.div>
    </>
  )
}

// ---------------------------------------------------------------- room music
const useMuted = () => {
  const [m, setM] = useState(() => soundPrefs().muted)
  useEffect(() => subscribeSound(() => setM(soundPrefs().muted)), [])
  return m
}

/** YouTube plays hidden at a low volume; Spotify shows its own compact player (it can't autoplay). */
/** a link back to what an admin chose; the server keeps only provider, kind and id */
const linkOf = (i: MusicItem) =>
  i.provider === 'youtube' ? (i.kind === 'playlist' ? `https://www.youtube.com/playlist?list=${i.id}` : `https://www.youtube.com/watch?v=${i.id}`) : `https://open.spotify.com/${i.kind}/${i.id}`
const KIND: Record<MusicItem['kind'], string> = { video: 'Video', playlist: 'Playlist', track: 'Track', album: 'Album', episode: 'Episode', show: 'Podcast' }
const Logo = ({ provider, size = 18 }: { provider: MusicItem['provider']; size?: number }) => <BrandIcon icon={provider === 'youtube' ? siYoutube : siSpotify} size={size} title={provider === 'youtube' ? 'YouTube' : 'Spotify'} />

export function RoomMusic({ store, canEdit, onEdit, onMeta }: { store: S; canEdit: boolean; onEdit: () => void; onMeta: (m: MusicMeta) => void }) {
  const roomId = useStore(store, (s) => s.roomId)
  const music = useStore(store, (s) => (s.roomId ? s.music[s.roomId] ?? null : null))
  const off = useStore(store, (s) => s.musicOff)
  const offset = useStore(store, (s) => s.clockOffset)
  // a meeting you can hear wins over music
  const meeting = useStore(store, (s) => !!s.inCall || !!s.listening)
  const muted = useMuted()
  const [title, setTitle] = useState<string | null>(null)
  const [spOn, setSpOn] = useState(false)
  useEffect(() => { setTitle(null); setSpOn(false) }, [music?.setAt])
  const playing = !!music && !off && !meeting && !muted
  const show = !!roomId && (!!music || canEdit)
  const spotify = music?.items[0]?.provider === 'spotify'
  const source = spotify ? 'Spotify' : 'YouTube'
  const queued = music && !spotify && (music.items.length > 1 || music.items[0]?.kind === 'playlist')
  const sub = !music ? 'Admins can add YouTube or Spotify'
    : meeting ? 'Paused for the meeting'
    : muted ? 'Sound is off'
    : off ? 'Off on this device'
    : spotify ? (!spOn ? 'Press play to join in' : music.items[0]!.kind === 'track' || music.items[0]!.kind === 'episode' ? 'Spotify · in time with the room' : 'Spotify · playing')
    : queued ? `${source} · ${music.items.length} in the queue` : `${source} · in time with the room`
  return (
    <div className="hud music-wrap">
      <AnimatePresence>
        {show && (
          <motion.div
            key={roomId}
            className="music-card"
            data-testid="room-music"
            initial={{ opacity: 0, y: DIST.base }}
            animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
            exit={{ opacity: 0, y: DIST.swap, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
          >
            {music && roomId && <RoomMusicPlayer music={music} playing={playing} offset={offset} onMeta={(m) => onMeta({ room: roomId, ...m })} onTitle={setTitle} onActive={setSpOn} />}
            <div className="music-row">
              <span className="music-logo" data-on={playing || undefined} data-provider={music?.items[0]?.provider}>
                {music ? <Logo provider={music.items[0]!.provider} size={22} /> : <Music2 size={18} aria-hidden="true" />}
                {playing && (!spotify || spOn) && <span className="music-eq speak-bars" aria-hidden="true"><i /><i /><i /></span>}
              </span>
              <span className="music-text">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.b key={title ?? 'room'} className="music-title" data-testid="music-title"
                    initial={{ opacity: 0, y: DIST.swap }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.swap, ease: EASE.inOut } }} exit={{ opacity: 0, y: -DIST.swap, transition: { duration: DUR.swap, ease: EASE.inOut } }}>
                    {music ? (playing && title ? title : 'Room music') : 'No music here'}
                  </motion.b>
                </AnimatePresence>
                <small>{sub}</small>
              </span>
              {music && (
                <button className="icon-btn" onClick={() => store.set({ musicOff: !off })} aria-label={off ? 'Play room music on this device' : 'Stop room music on this device'} aria-pressed={!off} data-testid="music-toggle">
                  <span className="icon-swap" key={off ? 'off' : 'on'}>{off ? <Play size={16} /> : <Pause size={16} />}</span>
                </button>
              )}
              {canEdit && (
                <button className="icon-btn" onClick={onEdit} aria-label="Choose room music" title="Choose room music (admins)" data-testid="music-edit">
                  <Settings2 size={16} />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function MusicEditor({ store, onSave, onClose }: { store: S; onSave: (urls: string[] | null) => Promise<string | null>; onClose: () => void }) {
  const roomName = useStore(store, (s) => s.roomName)
  const current = useStore(store, (s) => (s.roomId ? s.music[s.roomId] ?? null : null))
  const [queue, setQueue] = useState<string[]>(() => current?.items.map(linkOf) ?? [])
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  const parsed = queue.map((q) => parseMusicUrl(q))
  const add = (): string[] | null => {
    const v = url.trim()
    if (!v) return queue
    const p = parseMusicUrl(v)
    if (!p) { setError('Paste a YouTube or Spotify link (a video, playlist, track, album or episode).'); return null }
    if (queue.length >= MUSIC_MAX) { setError(`A room plays up to ${MUSIC_MAX} links.`); return null }
    const next = [...queue, v]
    setQueue(next)
    setUrl('')
    setError(null)
    return next
  }
  const run = async (v: string[] | null) => {
    setBusy(true)
    const err = await onSave(v)
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }
  return (
    <>
      <Scrim onClose={onClose} />
      <motion.form {...dialogMotion} className="help music-editor" role="dialog" aria-modal="true" aria-labelledby="me-title" onSubmit={(e) => { e.preventDefault(); add() }} data-testid="music-editor">
        <div className="ep-head">
          <h2 id="me-title">Music in {roomName}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <p>Everyone in the room hears the same moment, and the queue keeps going while the room is empty. Queue YouTube videos and playlists, or play one Spotify link.</p>
        {queue.length > 0 && (
          <ol className="music-queue" data-testid="music-queue">
            <AnimatePresence initial={false}>
              {queue.map((q, i) => (
                <motion.li key={q + i} layout initial={{ opacity: 0, y: DIST.swap }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }} exit={{ opacity: 0, transition: { duration: DUR.close } }}>
                  <span className="music-q-logo">{parsed[i] ? <Logo provider={parsed[i]!.provider} size={18} /> : <Music2 size={16} />}</span>
                  <span className="music-q-text"><b>{i + 1}. {parsed[i] ? `${parsed[i]!.provider === 'youtube' ? 'YouTube' : 'Spotify'} ${KIND[parsed[i]!.kind].toLowerCase()}` : 'Unknown link'}</b><small>{q.replace(/^https:\/\/(www\.)?/, '')}</small></span>
                  <button type="button" className="icon-btn" onClick={() => setQueue(queue.filter((_, j) => j !== i))} aria-label={`Remove link ${i + 1}`}><Trash2 size={15} /></button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
        <div className="music-add">
          <label className="ep-field">
            <span>{queue.length ? 'Add another link' : 'Link'}</span>
            <input ref={input} value={url} onChange={(e) => { setUrl(e.target.value); setError(null) }} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" spellCheck={false} data-testid="music-url" />
          </label>
          <button className="btn btn-ghost music-add-btn" disabled={!url.trim()} aria-label="Add to the queue" data-testid="music-add"><Plus size={16} /> Add</button>
        </div>
        {error && <p className="call-error" role="alert">{error}</p>}
        <div className="ep-actions">
          {current && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run(null)} data-testid="music-remove">Stop music</button>}
          <button type="button" className="btn btn-accent" disabled={busy || (!url.trim() && !queue.length)} onClick={() => { const q = add(); if (q?.length) void run(q) }} data-testid="music-save">
            {busy ? 'Saving…' : current ? 'Restart for the room' : 'Play for the room'}
          </button>
        </div>
      </motion.form>
    </>
  )
}

// ---------------------------------------------------------------- chat
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export interface PeopleActions {
  onWave: (id: string) => Promise<string | null>
  onInvite: (id: string) => Promise<string | null>
  onWalk: (id: string) => void
  onStatus: (s: Status) => void
  roomName: (id: string | null) => string | null
}

const STATUS: { id: Status; label: string }[] = [
  { id: 'free', label: 'Free' },
  { id: 'busy', label: 'Busy' },
  { id: 'focus', label: 'Focusing' },
]

/** what someone is up to, in a few words; "free" means free to talk right now */
function useAvailability(store: S) {
  const calls = useStore(store, (s) => s.calls)
  return (p: Person): { free: boolean; text: string; tone: 'free' | 'call' | 'busy' | 'focus' } => {
    const call = Object.values(calls).find((c) => c.participants.some((x) => x.id === p.id))
    if (call) return { free: false, text: 'In a meeting', tone: 'call' }
    if (p.status === 'focus') return { free: false, text: 'Focusing', tone: 'focus' }
    if (p.status === 'busy') return { free: false, text: 'Busy', tone: 'busy' }
    return { free: true, text: 'Free', tone: 'free' }
  }
}

function People({ store, actions }: { store: S; actions: PeopleActions }) {
  const people = useStore(store, (s) => s.people)
  const mine = useStore(store, (s) => s.myStatus)
  const inCall = useStore(store, (s) => s.inCall)
  const calls = useStore(store, (s) => s.calls)
  const avail = useAvailability(store)
  const [onlyFree, setOnlyFree] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [done, setDone] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const rows = people.map((p) => ({ p, a: avail(p) })).filter((x) => !onlyFree || x.a.free)
    .sort((x, y) => Number(y.a.free) - Number(x.a.free) || x.p.name.localeCompare(y.p.name))
  const freeCount = people.filter((p) => avail(p).free).length
  const act = async (id: string, kind: 'wave' | 'invite') => {
    setBusyId(id + kind)
    const err = await (kind === 'wave' ? actions.onWave(id) : actions.onInvite(id))
    setBusyId(null)
    if (err) setError(err)
    else { setError(null); setDone((d) => ({ ...d, [id + kind]: kind === 'wave' ? 'Waved' : 'Invited' })); setTimeout(() => setDone((d) => { const n = { ...d }; delete n[id + kind]; return n }), 4000) }
  }
  const myCall = inCall ? calls[inCall] : null
  return (
    <div className="people" data-testid="people">
      <div className="people-me">
        <span>You are</span>
        <div className="seg" role="radiogroup" aria-label="Your status">
          {STATUS.map((x) => (
            <button key={x.id} role="radio" aria-checked={mine === x.id} className="seg-btn" onClick={() => actions.onStatus(x.id)} data-testid={`status-${x.id}`}>
              {mine === x.id && <motion.span layoutId="status-pill" className="seg-pill" transition={{ duration: DUR.open, ease: EASE.smoothOut }} />}
              <span className="seg-label"><i className="dot" data-tone={x.id} />{x.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="people-filter">
        <button className="chip" aria-pressed={onlyFree} onClick={() => setOnlyFree(!onlyFree)} data-testid="people-free">
          See who&rsquo;s free <b>{freeCount}</b>
        </button>
        <span>{people.length} online</span>
      </div>
      {error && <p className="call-error" role="alert">{error}</p>}
      <ol className="people-list">
        {rows.length === 0 && <li className="chat-empty">{people.length ? 'Nobody is free right now.' : 'Nobody else is on campus yet.'}</li>}
        <AnimatePresence initial={false}>
          {rows.map(({ p, a }) => {
            const inMine = !!myCall?.participants.some((x) => x.id === p.id)
            const where = actions.roomName(p.room)
            return (
              <motion.li key={p.id} layout className="person" data-testid="person" data-person={p.id} data-free={a.free || undefined}
                initial={{ opacity: 0, y: DIST.swap }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }} exit={{ opacity: 0, transition: { duration: DUR.close } }}>
                <span className="person-face"><Face avatar={p.avatar} size={34} /><i className="dot" data-tone={a.tone} /></span>
                <span className="person-text">
                  <b>{p.name}</b>
                  <small>{a.text}{where ? ` · ${where}` : ''}</small>
                </span>
                <span className="person-actions">
                  {done[p.id + 'wave'] || done[p.id + 'invite'] ? (
                    <motion.span className="person-done" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1, transition: { duration: DUR.open, ease: EASE.bounce } }}><Check size={14} />{done[p.id + 'wave'] ?? done[p.id + 'invite']}</motion.span>
                  ) : (
                    <>
                      {p.status !== 'focus' && (
                        <button className="icon-btn" disabled={busyId === p.id + 'wave'} onClick={() => void act(p.id, 'wave')} aria-label={`Wave at ${p.name}`} title="Wave" data-testid="person-wave"><Hand size={16} /></button>
                      )}
                      {inCall && !inMine && (
                        <button className="icon-btn" disabled={busyId === p.id + 'invite'} onClick={() => void act(p.id, 'invite')} aria-label={`Invite ${p.name} to your meeting`} title="Invite to your meeting" data-testid="person-invite"><UserPlus size={16} /></button>
                      )}
                      <button className="icon-btn" onClick={() => actions.onWalk(p.id)} aria-label={`Walk over to ${p.name}`} title="Walk over" data-testid="person-walk"><Footprints size={16} /></button>
                    </>
                  )}
                </span>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ol>
    </div>
  )
}

/** waves and meeting invites, top right, until answered or dismissed */
export function Pings({ store, onWalkTo, onWalkToRoom, onWave, roomName }: { store: S; onWalkTo: (id: string) => void; onWalkToRoom: (room: string) => void; onWave: (id: string) => Promise<string | null>; roomName: (id: string | null) => string | null }) {
  const pings = useStore(store, (s) => s.pings)
  const dismiss = (id: string) => store.set((s) => ({ pings: s.pings.filter((p) => p.id !== id) }))
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t) }, [])
  const ago = (at: number) => { const s = (Date.now() - at) / 1000; return s < 45 ? 'Now' : s < 3600 ? `${Math.round(s / 60)} min ago` : time(at) }
  return (
    <div className="hud pings" aria-live="polite">
      <AnimatePresence initial={false}>
        {pings.map((p) => (
          <motion.div key={p.id} layout className="ping" data-testid={`ping-${p.kind}`}
            initial={{ opacity: 0, y: -DIST.base, scale: SCALE.open }} animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
            exit={{ opacity: 0, scale: SCALE.open, transition: { duration: DUR.close, ease: EASE.smoothOut } }}>
            <div className="ping-head">
              <span className="person-face">
                <motion.span className="ping-wave" initial={p.kind === 'wave' ? { rotate: 0 } : false} animate={p.kind === 'wave' ? { rotate: [0, 18, -8, 18, 0] } : undefined} transition={{ duration: 1, delay: 0.2 }}>
                  <Face avatar={p.from.avatar} size={44} />
                </motion.span>
                <i className="dot" data-tone="free" />
              </span>
              <span className="ping-text">
                <b>{p.kind === 'wave' ? `${p.from.name} waved at you` : `${p.from.name} invited you to a meeting`}</b>
                <small>{p.kind === 'invite' && p.room ? `${roomName(p.room) ?? 'A room'} · ` : ''}{ago(p.at)}</small>
              </span>
              <button className="icon-btn" onClick={() => dismiss(p.id)} aria-label="Dismiss"><X size={16} /></button>
            </div>
            <div className="ping-actions">
              {p.kind === 'wave' && (
                <button className="btn btn-ghost" onClick={() => { void onWave(p.from.id); dismiss(p.id) }} data-testid="ping-wave-back"><Hand size={16} /> Wave back</button>
              )}
              <button className="btn btn-accent" onClick={() => { if (p.kind === 'invite' && p.room) onWalkToRoom(p.room); else onWalkTo(p.from.id); dismiss(p.id) }} data-testid="ping-walk">
                <Footprints size={16} /> Walk over
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function ChatPanel({ store, onSend, onClose, people }: { store: S; onSend: (c: ChatChannel, text: string) => Promise<string | null>; onClose: () => void; people: PeopleActions }) {
  const channel = useStore(store, (s) => s.chatChannel)
  const roomId = useStore(store, (s) => s.roomId)
  const roomName = useStore(store, (s) => s.roomName)
  const inCall = useStore(store, (s) => s.inCall)
  const me = useStore(store, (s) => s.me.id)
  const all = useStore(store, (s) => s.chat)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const list = useRef<HTMLOListElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const tabs: { id: ChatChannel | 'people'; label: string; on: boolean }[] = [
    { id: 'room', label: 'Room', on: !!roomId },
    { id: 'call', label: 'Call', on: !!inCall },
    { id: 'everyone', label: 'Campus', on: true },
    { id: 'people', label: 'People', on: true },
  ]
  const tab = tabs.find((t) => t.id === channel)?.on ? channel : 'everyone'
  const live: ChatChannel = tab === 'people' ? 'everyone' : tab
  const shown = all.filter((m) => m.channel === live && (live === 'everyone' || m.room === (live === 'call' ? inCall : roomId)))
  useEffect(() => { input.current?.focus() }, [tab])
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }) }, [shown.length])
  const send = async () => {
    const t = text.trim()
    if (!t) return
    setText('')
    const err = await onSend(live, t)
    if (err) { setError(err); setText(t) } else setError(null)
  }
  const placeholder = live === 'room' ? `Message people in ${roomName ?? 'this room'}` : live === 'call' ? 'Message the call' : 'Message everyone on campus'
  return (
    <motion.aside
      className="hud chat"
      aria-label="Chat"
      data-testid="chat"
      initial={{ opacity: 0, x: -DIST.base * 2 }}
      animate={{ opacity: 1, x: 0, transition: { duration: DUR.panel, ease: EASE.smoothOut } }}
      exit={{ opacity: 0, x: -DIST.base * 2, transition: { duration: DUR.panelClose, ease: EASE.smoothOut } }}
    >
      <div className="chat-head">
        <div className="chat-tabs" role="tablist">
          {tabs.filter((t) => t.on).map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className="chat-tab" onClick={() => store.set({ chatChannel: t.id })} data-testid={`chat-tab-${t.id}`}>
              {tab === t.id && <motion.span layoutId="chat-tab-pill" className="chat-tab-pill" transition={{ duration: DUR.open, ease: EASE.smoothOut }} />}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close chat"><X size={18} /></button>
      </div>
      {tab === 'people' ? <People store={store} actions={people} /> : <>
      <ol className="chat-list" ref={list} aria-live="polite">
        {shown.length === 0 && <li className="chat-empty">{live === 'everyone' ? 'Say hello to the whole campus.' : live === 'call' ? 'Only people on this call see these messages.' : 'Only people in this room see these messages.'}</li>}
        <AnimatePresence initial={false}>
          {shown.map((m, i) => {
            const grouped = i > 0 && shown[i - 1]!.from.id === m.from.id && m.at - shown[i - 1]!.at < 120_000
            return (
              <motion.li key={m.id} className="chat-msg" data-mine={m.from.id === me || undefined} data-grouped={grouped || undefined} data-testid="chat-msg"
                initial={{ opacity: 0, y: DIST.swap }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}>
                {!grouped && <Face avatar={m.from.avatar} size={28} />}
                <div>
                  {!grouped && <p className="chat-meta"><b>{m.from.id === me ? 'You' : m.from.name}</b>{m.from.role !== 'member' && <span className="chat-role">{m.from.role === 'admin' ? 'Admin' : 'Mod'}</span>}<time>{time(m.at)}</time></p>}
                  <p className="chat-text">{m.text}</p>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ol>
      {error && <p className="call-error chat-error" role="alert">{error}</p>}
      <form className="chat-compose" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <textarea
          ref={input}
          rows={1}
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}
          placeholder={placeholder}
          aria-label={placeholder}
          data-testid="chat-input"
        />
        <button className="icon-btn chat-send" data-ready={!!text.trim() || undefined} disabled={!text.trim()} aria-label="Send" data-testid="chat-send"><Send size={18} /></button>
      </form>
      </>}
    </motion.aside>
  )
}

/** walk up to the maker by the fountain and say hello */
export function MakerCard({ store }: { store: S }) {
  const near = useStore(store, (s) => s.makerNear)
  return (
    <div className="hud maker-wrap">
      <AnimatePresence>
        {near && (
          <motion.div className="maker-card" data-testid="maker-card"
            initial={{ opacity: 0, y: DIST.base, scale: SCALE.open }} animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
            exit={{ opacity: 0, y: DIST.swap, transition: { duration: DUR.close, ease: EASE.smoothOut } }}>
            <span className="maker-face" aria-hidden="true" style={faceStyle(MAKER.sheet, 44)} />
            <span className="maker-text">
              <b>Made by {MAKER.name}</b>
              <small>He built this campus. Come say hi.</small>
            </span>
            <a className="btn btn-accent maker-go" href={MAKER.url} target="_blank" rel="noopener noreferrer" data-sfx="open" data-testid="maker-link">
              harshit.page <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
