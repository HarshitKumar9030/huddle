'use client'
import { Moon, Sun } from 'lucide-react'
import { useDark } from '@/lib/theme'
import { switchTheme } from '@/lib/theme-wipe'

/** Sun / moon switch. The icon is the state you will switch to. */
export function ThemeToggle({ className = 'icon-btn', onToggled }: { className?: string; onToggled?: () => void }) {
  const dark = useDark()
  return (
    <button
      type="button"
      className={className}
      onClick={() => { switchTheme(); onToggled?.() }}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Light theme' : 'Dark theme'}
      data-sfx="switch"
      data-testid="theme-toggle"
    >
      <span className="icon-swap" key={dark ? 'd' : 'l'}>{dark ? <Sun size={20} /> : <Moon size={20} />}</span>
    </button>
  )
}
