'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Music2, Pause, Play, Send, Settings2, Shuffle, X, Check, Lock } from 'lucide-react'
import { DUR, EASE, DIST, SCALE } from '@huddle/ui/motion'
import { musicEmbedUrl, type ChatChannel, type Music, type Role } from '@huddle/protocol'
import { useStore, type Store, type WorldUI } from '@/lib/store'
import { soundPrefs, subscribeSound } from '@/lib/sfx'
import { faceStyle } from './Call'

type S = Store<WorldUI>
export interface Person { id: string; name: string; avatar: number; role: Role; room: string | null }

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
              <button type="button" className="invite-row" role="checkbox" aria-checked={picked.has(p.id)} onClick={() => toggle(p.id)} data-testid="invite-row">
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
function MusicPlayer({ music, playing }: { music: Music; playing: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const yt = music.provider === 'youtube'
  const cmd = (func: string, args: unknown[] = []) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com')
  useEffect(() => {
    if (!yt) return
    const t = setTimeout(() => { cmd('setVolume', [30]); cmd(playing ? 'playVideo' : 'pauseVideo') }, 300)
    return () => clearTimeout(t)
  })
  if (yt) {
    return (
      <iframe
        ref={frame}
        className="music-yt"
        title="Room music"
        src={musicEmbedUrl(music)}
        allow="autoplay; encrypted-media"
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => { cmd('setVolume', [30]); if (!playing) cmd('pauseVideo') }}
        tabIndex={-1}
        aria-hidden="true"
      />
    )
  }
  return playing ? (
    <iframe className="music-spotify" title="Room music on Spotify" src={musicEmbedUrl(music)} height={80} allow="autoplay; clipboard-write; encrypted-media" loading="lazy" />
  ) : null
}

export function RoomMusic({ store, canEdit, onEdit }: { store: S; canEdit: boolean; onEdit: () => void }) {
  const roomId = useStore(store, (s) => s.roomId)
  const music = useStore(store, (s) => (s.roomId ? s.music[s.roomId] ?? null : null))
  const off = useStore(store, (s) => s.musicOff)
  // a meeting you can hear wins over music
  const meeting = useStore(store, (s) => !!s.inCall || !!s.listening)
  const muted = useMuted()
  const playing = !!music && !off && !meeting && !muted
  const show = !!roomId && (!!music || canEdit)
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
            {music && <MusicPlayer key={music.provider + music.id} music={music} playing={playing} />}
            <div className="music-row">
              <span className="music-icon" data-on={playing || undefined}>
                {playing && music?.provider === 'youtube' ? <span className="speak-bars" aria-hidden="true"><i /><i /><i /></span> : <Music2 size={16} aria-hidden="true" />}
              </span>
              <span className="music-text">
                <b>{music ? 'Room music' : 'No music here'}</b>
                <small>{!music ? 'Admins can add YouTube or Spotify' : meeting ? 'Paused for the meeting' : muted ? 'Sound is off' : off ? 'Off on this device' : music.provider === 'youtube' ? 'From YouTube' : 'Press play on Spotify'}</small>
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

export function MusicEditor({ store, onSave, onClose }: { store: S; onSave: (url: string | null) => Promise<string | null>; onClose: () => void }) {
  const roomName = useStore(store, (s) => s.roomName)
  const current = useStore(store, (s) => (s.roomId ? s.music[s.roomId] ?? null : null))
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  const run = async (v: string | null) => {
    setBusy(true)
    const err = await onSave(v)
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }
  return (
    <>
      <Scrim onClose={onClose} />
      <motion.form {...dialogMotion} className="help music-editor" role="dialog" aria-modal="true" aria-labelledby="me-title" onSubmit={(e) => { e.preventDefault(); if (url.trim()) void run(url.trim()) }} data-testid="music-editor">
        <div className="ep-head">
          <h2 id="me-title">Music in {roomName}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <p>Plays for everyone in this room when no meeting is on. Paste a YouTube video or playlist, or a Spotify track, album, playlist or episode.</p>
        <label className="ep-field">
          <span>Link</span>
          <input ref={input} value={url} onChange={(e) => { setUrl(e.target.value); setError(null) }} placeholder={current ? 'Paste a link to replace the current music' : 'https://www.youtube.com/watch?v=…'} inputMode="url" spellCheck={false} data-testid="music-url" />
        </label>
        {current && <p className="music-current">Now: {current.provider === 'youtube' ? 'YouTube' : 'Spotify'} {current.kind}</p>}
        {error && <p className="call-error" role="alert">{error}</p>}
        <div className="ep-actions">
          {current && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run(null)} data-testid="music-remove">Remove music</button>}
          <button className="btn btn-accent" disabled={busy || !url.trim()} data-testid="music-save">{busy ? 'Saving…' : 'Play here'}</button>
        </div>
      </motion.form>
    </>
  )
}

// ---------------------------------------------------------------- chat
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function ChatPanel({ store, onSend, onClose }: { store: S; onSend: (c: ChatChannel, text: string) => Promise<string | null>; onClose: () => void }) {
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
  const tabs: { id: ChatChannel; label: string; on: boolean }[] = [
    { id: 'room', label: roomName ?? 'Room', on: !!roomId },
    { id: 'call', label: 'Call', on: !!inCall },
    { id: 'everyone', label: 'Everyone', on: true },
  ]
  const live = tabs.find((t) => t.id === channel)?.on ? channel : 'everyone'
  const shown = all.filter((m) => m.channel === live && (live === 'everyone' || m.room === (live === 'call' ? inCall : roomId)))
  useEffect(() => { input.current?.focus() }, [live])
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
            <button key={t.id} role="tab" aria-selected={live === t.id} className="chat-tab" onClick={() => store.set({ chatChannel: t.id })} data-testid={`chat-tab-${t.id}`}>
              {live === t.id && <motion.span layoutId="chat-tab-pill" className="chat-tab-pill" transition={{ duration: DUR.open, ease: EASE.smoothOut }} />}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close chat"><X size={18} /></button>
      </div>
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
        <button className="icon-btn chat-send" disabled={!text.trim()} aria-label="Send" data-testid="chat-send"><Send size={18} /></button>
      </form>
    </motion.aside>
  )
}
