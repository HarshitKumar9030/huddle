'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Keyboard, LogOut, MapPin, UserRound } from 'lucide-react'
import { DUR, EASE, DIST } from '@huddle/ui/motion'
import type { DevIdentity } from '@/lib/dev-identity'
import { faceStyle } from './Call'

/**
 * Account menu in the top right. Today it shows the development identity; once credential
 * sign-in lands it carries the signed-in profile, edit profile and sign out.
 */
export function ProfileMenu({ identity, avatarSheet, onHelp, spawnSeat, onClearSpawn }: { identity: DevIdentity; avatarSheet: string; onHelp: () => void; spawnSeat: { id: string; label: string } | null; onClearSpawn: () => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(false); root.current?.querySelector<HTMLButtonElement>('.profile-trigger')?.focus() }
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('keydown', key, true)
    // first item takes focus so arrow keys and Enter work right away
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('[role=menuitem]:not([aria-disabled=true])')?.focus())
    return () => { window.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key, true) }
  }, [open])

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  const face = (size: number) => (
    <span aria-hidden="true" className="profile-face" style={faceStyle(avatarSheet, size)} />
  )

  return (
    <div className="profile" ref={root}>
      <button
        className="profile-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        data-sfx={open ? 'close' : 'open'}
        data-testid="profile-trigger"
      >
        {face(36)}
        <span className="profile-name">{identity.displayName}</span>
        <motion.span className="profile-chev" animate={{ rotate: open ? 180 : 0 }} transition={{ duration: DUR.open, ease: EASE.smoothOut }}>
          <ChevronDown size={16} aria-hidden="true" />
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="menu"
            aria-label="Account"
            className="profile-menu"
            onKeyDown={onMenuKey}
            style={{ transformOrigin: '100% 0%' }}
            initial={{ opacity: 0, y: -DIST.swap, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
            exit={{ opacity: 0, y: -DIST.swap, scale: 0.99, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
            data-testid="profile-menu"
          >
            <div className="profile-card">
              {face(44)}
              <div>
                <b>{identity.displayName}</b>
                <small>Development identity · this device only</small>
              </div>
            </div>
            <div className="menu-spawn" data-testid="menu-spawn">
              <MapPin size={18} aria-hidden="true" />
              <span><small>You start at</small>{spawnSeat ? spawnSeat.label : 'the Main Gate'}</span>
              {spawnSeat && <button role="menuitem" className="menu-link" onClick={() => { onClearSpawn(); setOpen(false) }}>Reset</button>}
            </div>
            <button role="menuitem" className="menu-item" aria-disabled="true" tabIndex={-1} title="Arrives with sign-in">
              <UserRound size={18} aria-hidden="true" /> Edit profile <span className="menu-soon">Soon</span>
            </button>
            <button role="menuitem" className="menu-item" onClick={() => { setOpen(false); onHelp() }}>
              <Keyboard size={18} aria-hidden="true" /> Keyboard shortcuts <kbd>?</kbd>
            </button>
            <div className="menu-sep" aria-hidden="true" />
            <button role="menuitem" className="menu-item" aria-disabled="true" tabIndex={-1} title="Arrives with sign-in">
              <LogOut size={18} aria-hidden="true" /> Sign out <span className="menu-soon">Soon</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
