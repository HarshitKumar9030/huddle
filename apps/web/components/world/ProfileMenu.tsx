'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Keyboard, LogOut, Gauge, MapPin, UserRound } from 'lucide-react'
import { DUR, EASE, DIST } from '@huddle/ui/motion'
import type { Role } from '@huddle/protocol'
import { faceStyle } from './Call'

/**
 * Account menu in the top right. Today it shows the development identity; once credential
 * sign-in lands it carries the signed-in profile, edit profile and sign out.
 */
const ROLES: { id: Role; label: string }[] = [{ id: 'member', label: 'Member' }, { id: 'moderator', label: 'Moderator' }, { id: 'admin', label: 'Admin' }]
const ROLE_NAME: Record<Role, string> = { member: 'Member', moderator: 'Moderator', admin: 'Admin' }

export function ProfileMenu({ me, dev, onHelp, spawnSeat, onClearSpawn, onEditProfile, onRole }: { me: { id?: string; name: string; avatar: number; role: Role }; dev: boolean; onHelp: () => void; spawnSeat: { id: string; label: string } | null; onClearSpawn: () => void; onEditProfile: () => void; onRole: (r: Role) => void }) {
  const avatarSheet = `/avatars/v2/sheets/${me.avatar}.png`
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
        data-person={me.id}
      >
        {face(36)}
        <span className="profile-name">{me.name}</span>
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
                <b>{me.name}</b>
                <small>{ROLE_NAME[me.role]}{dev ? ' · development identity, this browser only' : ''}</small>
              </div>
            </div>
            <div className="menu-spawn" data-testid="menu-spawn">
              <MapPin size={18} aria-hidden="true" />
              <span><small>You start at</small>{spawnSeat ? spawnSeat.label : 'the Main Gate'}</span>
              {spawnSeat && <button role="menuitem" className="menu-link" onClick={() => { onClearSpawn(); setOpen(false) }}>Reset</button>}
            </div>
            <button role="menuitem" className="menu-item" onClick={() => { setOpen(false); onEditProfile() }} data-testid="menu-edit-profile">
              <UserRound size={18} aria-hidden="true" /> Edit profile
            </button>
            {dev && (
              <div className="menu-role" data-testid="menu-role">
                <small>Role · development only</small>
                <div className="menu-role-seg" role="radiogroup" aria-label="Role (development only)">
                  {ROLES.map((r) => (
                    <button key={r.id} role="radio" aria-checked={me.role === r.id} className="menu-role-btn" onClick={() => onRole(r.id)} data-testid={`role-${r.id}`}>
                      {me.role === r.id && <motion.span layoutId="menu-role-pill" className="menu-role-pill" transition={{ duration: DUR.open, ease: EASE.smoothOut }} />}
                      <span>{r.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!dev && me.role === 'admin' && (
              <a role="menuitem" className="menu-item" href="/ops" data-testid="open-ops">
                <Gauge size={18} aria-hidden="true" /> Ops panel
              </a>
            )}
            <button role="menuitem" className="menu-item" onClick={() => { setOpen(false); onHelp() }}>
              <Keyboard size={18} aria-hidden="true" /> Keyboard shortcuts <kbd>?</kbd>
            </button>
            <div className="menu-sep" aria-hidden="true" />
            {dev ? (
              <button role="menuitem" className="menu-item" aria-disabled="true" tabIndex={-1} title="Development guests have nothing to sign out of">
                <LogOut size={18} aria-hidden="true" /> Sign out <span className="menu-soon">Dev</span>
              </button>
            ) : (
              <button role="menuitem" className="menu-item" data-testid="sign-out" onClick={() => { setOpen(false); void fetch('/api/auth/signout', { method: 'POST' }).finally(() => window.location.replace('/')) }}>
                <LogOut size={18} aria-hidden="true" /> Sign out
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
