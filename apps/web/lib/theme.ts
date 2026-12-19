'use client'
import { useSyncExternalStore } from 'react'

/** Theme preference: follows the system unless the person picks one. `.dark` on <html>. */
export type ThemePref = 'system' | 'light' | 'dark'
const KEY = 'huddle.theme'
const subs = new Set<() => void>()

/** Runs before first paint (inlined in <head>) so there is no flash of the wrong theme. */
export const THEME_BOOT = `(function(){try{var p=localStorage.getItem('${KEY}')||'system';var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light'}catch(e){}})()`

function read(): ThemePref {
  try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system' } catch { return 'system' }
}
const mq = () => matchMedia('(prefers-color-scheme: dark)')
function resolve(p: ThemePref) { return p === 'dark' || (p === 'system' && mq().matches) }

let pref: ThemePref = typeof window === 'undefined' ? 'system' : read()
let dark = typeof window === 'undefined' ? false : document.documentElement.classList.contains('dark')

function apply() {
  dark = resolve(pref)
  const r = document.documentElement
  r.classList.toggle('dark', dark)
  r.style.colorScheme = dark ? 'dark' : 'light'
  subs.forEach((f) => f())
}

if (typeof window !== 'undefined') mq().addEventListener('change', () => { if (pref === 'system') apply() })

export function setThemePref(p: ThemePref) {
  pref = p
  try { if (p === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p) } catch { /* private mode */ }
  apply()
}
/** Flip relative to what is showing now. */
export function toggleTheme() { setThemePref(dark ? 'light' : 'dark') }
export function isDark() { return dark }
export function themePref() { return pref }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export function useDark() { return useSyncExternalStore(subscribe, isDark, () => false) }
export function useThemePref() { return useSyncExternalStore(subscribe, themePref, () => 'system' as ThemePref) }
