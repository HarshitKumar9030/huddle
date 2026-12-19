'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import { DUR, EASE, SCALE } from '@huddle/ui/motion'

export interface SelectOption<T extends string> { value: T; label: string }

/**
 * A listbox that matches the app instead of the browser's own select: paper surfaces, one accent,
 * the open/close motion from the token scale. Keyboard: arrows, Home/End, Enter or Space, Escape,
 * and typing a letter jumps to the option that starts with it.
 */
export function Select<T extends string>({ value, options, onChange, label, disabled, size = 'md', testId }: {
  value: T
  options: SelectOption<T>[]
  onChange: (v: T) => void
  label: string
  disabled?: boolean
  size?: 'sm' | 'md'
  testId?: string
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()
  const reduce = useReducedMotion()
  const current = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    requestAnimationFrame(() => list.current?.focus())
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open, options, value])

  function pick(i: number) {
    const o = options[i]
    setOpen(false)
    button.current?.focus()
    if (o && o.value !== value) onChange(o.value)
  }

  function onKey(e: React.KeyboardEvent) {
    const last = options.length - 1
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(last, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(last) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active) }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); setOpen(false); button.current?.focus() }
    else if (e.key.length === 1) {
      const k = e.key.toLowerCase()
      const i = options.findIndex((o, j) => j > active && o.label.toLowerCase().startsWith(k))
      const first = options.findIndex((o) => o.label.toLowerCase().startsWith(k))
      if (i >= 0 || first >= 0) setActive(i >= 0 ? i : first)
    }
  }

  return (
    <div className="select" data-size={size} ref={root}>
      <button
        ref={button}
        type="button"
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${current?.label ?? ''}`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true) } }}
        data-testid={testId}
      >
        <span>{current?.label}</span>
        <ChevronDown size={16} aria-hidden="true" className="select-chevron" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            className="select-list"
            onKeyDown={onKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: SCALE.dropdown, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: SCALE.dropdownClose, transition: { duration: DUR.close, ease: EASE.smoothOut } }}
          >
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                data-active={i === active || undefined}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(i)}
              >
                <span>{o.label}</span>
                {o.value === value && <Check size={16} aria-hidden="true" />}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
