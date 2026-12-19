'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { play, soundPrefs, subscribeSound, unlockAudio, type Sfx } from '@/lib/sfx'

/**
 * Global listener: any element with data-sfx="tap|open|close|switch|chime" plays it on click.
 * Audio unlocks on the first gesture only; nothing ever autoplays.
 */
export function SoundLayer() {
  useEffect(() => {
    const unlock = () => unlockAudio()
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-sfx]')
      if (el && !(el as HTMLButtonElement).disabled) play(el.dataset.sfx as Sfx)
    }
    window.addEventListener('pointerdown', unlock, { capture: true })
    window.addEventListener('keydown', unlock, { capture: true })
    window.addEventListener('click', onClick, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true })
      window.removeEventListener('keydown', unlock, { capture: true })
      window.removeEventListener('click', onClick, { capture: true })
    }
  }, [])
  return null
}

export function useSoundPrefs() {
  return useSyncExternalStore(subscribeSound, soundPrefs, soundPrefs)
}
