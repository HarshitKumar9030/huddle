'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Armchair, Building2, Bug, Crosshair, Keyboard, LayoutList, Map as MapIcon, MapPin, Search, ZoomIn, ZoomOut, Volume2, Footprints, Moon } from 'lucide-react'
import { DUR, EASE, SCALE, DIST } from '@huddle/ui/motion'
import type { CampusEngine } from '@/lib/engine/engine'
import type { Store, WorldUI } from '@/lib/store'
import { setSoundPrefs, soundPrefs } from '@/lib/sfx'
import { isDark } from '@/lib/theme'
import { switchTheme } from '@/lib/theme-wipe'

interface Item { id: string; group: 'Places' | 'Seats' | 'Commands'; label: string; hint?: string; keywords: string; icon: React.ReactNode; run: () => void }

export function Palette({ engine, store, onClose, onPlaces, onHelp }: { engine: CampusEngine; store: Store<WorldUI>; onClose: () => void; onPlaces: () => void; onHelp: () => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])

  const items = useMemo<Item[]>(() => {
    const m = engine.map.manifest
    const done = (f: () => void) => () => { onClose(); f() }
    const places: Item[] = [
      ...m.rooms.map((r) => ({ id: 'room:' + r.id, group: 'Places' as const, label: r.name, hint: r.activity, keywords: `${r.name} ${r.sign} ${r.activity} ${r.kind} ${r.id}`, icon: <Building2 size={18} />, run: done(() => engine.walkToRoom(r.id)) })),
      ...m.landmarks.map((l) => ({ id: 'lm:' + l.id, group: 'Places' as const, label: l.name, hint: 'Landmark', keywords: `${l.name} ${l.id} outside`, icon: <MapPin size={18} />, run: done(() => engine.walkToLandmark(l.id)) })),
    ]
    const seats: Item[] = m.rooms.filter((r) => r.seatCount > 0).map((r) => ({ id: 'seat:' + r.id, group: 'Seats' as const, label: `Find a seat in ${r.name}`, hint: `${r.seatCount} seats`, keywords: `seat sit desk chair ${r.name} ${r.id}`, icon: <Armchair size={18} />, run: done(() => engine.walkToFreeSeat(r.id)) }))
    const commands: Item[] = [
      { id: 'c:recenter', group: 'Commands', label: 'Recenter on me', hint: 'C', keywords: 'recenter center camera me find', icon: <Crosshair size={18} />, run: done(() => engine.recenter()) },
      { id: 'c:places', group: 'Commands', label: 'Open places list', hint: 'P', keywords: 'places directory list screen reader rooms', icon: <LayoutList size={18} />, run: onPlaces },
      { id: 'c:zin', group: 'Commands', label: 'Zoom in', hint: '+', keywords: 'zoom in closer', icon: <ZoomIn size={18} />, run: done(() => engine.zoomBy(1)) },
      { id: 'c:zout', group: 'Commands', label: 'Zoom out', hint: '−', keywords: 'zoom out overview', icon: <ZoomOut size={18} />, run: done(() => engine.zoomBy(-1)) },
      { id: 'c:mini', group: 'Commands', label: 'Toggle minimap', hint: 'M', keywords: 'minimap map overview', icon: <MapIcon size={18} />, run: done(() => store.set((s) => ({ minimap: !s.minimap }))) },
      { id: 'c:theme', group: 'Commands', label: isDark() ? 'Switch to light theme' : 'Switch to dark theme', keywords: 'theme dark light night day mode appearance', icon: <Moon size={18} />, run: done(() => switchTheme()) },
      { id: 'c:sound', group: 'Commands', label: soundPrefs().muted ? 'Turn sound on' : 'Mute sound', keywords: 'sound audio mute unmute sfx volume', icon: <Volume2 size={18} />, run: done(() => setSoundPrefs({ muted: !soundPrefs().muted })) },
      { id: 'c:steps', group: 'Commands', label: soundPrefs().steps ? 'Turn footstep sounds off' : 'Turn footstep sounds on', keywords: 'footsteps steps walking sound', icon: <Footprints size={18} />, run: done(() => setSoundPrefs({ steps: !soundPrefs().steps })) },
      { id: 'c:dev', group: 'Commands', label: 'Toggle developer overlay', hint: 'F', keywords: 'debug developer overlay collision feet latency', icon: <Bug size={18} />, run: done(() => store.set((s) => ({ debug: !s.debug }))) },
      { id: 'c:help', group: 'Commands', label: 'Keyboard shortcuts', hint: '?', keywords: 'help keyboard shortcuts keys', icon: <Keyboard size={18} />, run: onHelp },
    ]
    return [...places, ...seats, ...commands]
  }, [engine, store, onClose, onPlaces, onHelp])

  const filtered = useMemo(() => {
    const tokens = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
    if (!tokens.length) return items
    return items.filter((i) => tokens.every((t) => `${i.label} ${i.keywords}`.toLowerCase().includes(t)))
  }, [items, q])
  useEffect(() => setSel(0), [q])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(filtered.length - 1, s + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); filtered[sel]?.run() }
  }
  useEffect(() => { document.getElementById(`pal-${sel}`)?.scrollIntoView({ block: 'nearest' }) }, [sel])

  let lastGroup = ''
  return (
    <>
      <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }} exit={{ opacity: 0, transition: { duration: DUR.close, ease: EASE.smoothOut } }} />
      <motion.div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search places and commands"
        initial={{ opacity: 0, scale: SCALE.open, x: '-50%', y: -DIST.base }}
        animate={{ opacity: 1, scale: 1, x: '-50%', y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
        exit={{ opacity: 0, scale: SCALE.open, x: '-50%', y: -4, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
        data-testid="palette"
      >
        <div className="palette-input">
          <Search size={18} aria-hidden="true" color="var(--ink-soft)" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Go to a room, find a seat, or run a command"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={filtered.length ? `pal-${sel}` : undefined}
            aria-autocomplete="list"
          />
          <kbd>esc</kbd>
        </div>
        <ul className="palette-list" id="palette-list" role="listbox" aria-label="Results">
          {filtered.length === 0 && <li className="palette-empty">Nothing matches “{q}”. Try a room name like Hinton or Pod.</li>}
          {filtered.map((item, i) => {
            const head = item.group !== lastGroup ? item.group : null
            lastGroup = item.group
            return (
              <li key={item.id} role="presentation">
                {head && <div className="palette-group" aria-hidden="true">{head}</div>}
                <div id={`pal-${i}`} role="option" aria-label={item.hint ? `${item.label}, ${item.hint}` : item.label} aria-selected={i === sel} className="palette-item" onMouseMove={() => setSel(i)} onClick={() => item.run()}>
                  {item.icon}
                  <span>{item.label}</span>
                  {item.hint && <small>{item.hint}</small>}
                </div>
              </li>
            )
          })}
        </ul>
      </motion.div>
    </>
  )
}
