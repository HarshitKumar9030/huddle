'use client'
import { useSyncExternalStore } from 'react'
import type { CallState } from '@huddle/protocol'

/** Tiny external store. The engine writes here only when something visible changes, never per frame. */
export function createStore<T extends object>(initial: T) {
  let state = initial
  const subs = new Set<() => void>()
  return {
    get: () => state,
    set(patch: Partial<T> | ((s: T) => Partial<T>)) {
      const p = typeof patch === 'function' ? patch(state) : patch
      let changed = false
      for (const k in p) if (!Object.is(p[k], state[k])) { changed = true; break }
      if (!changed) return
      state = { ...state, ...p }
      subs.forEach((f) => f())
    },
    subscribe(f: () => void) {
      subs.add(f)
      return () => subs.delete(f)
    },
  }
}
export type Store<T extends object> = ReturnType<typeof createStore<T>>

export function useStore<T extends object, S>(store: Store<T>, select: (s: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => select(store.get()), () => select(store.get()))
}

export interface Notice {
  id: number
  kind: 'info' | 'error'
  text: string
}

export interface WorldUI {
  status: 'loading' | 'ready' | 'error' | 'reload'
  progress: number
  error: string | null
  mapVersion: string | null
  zoneId: string
  zoneName: string
  roomId: string | null
  roomName: string | null
  roomCapacity: number | null
  seatPrompt: { id: string; label: string } | null
  sitting: { id: string; label: string } | null
  routing: { label: string } | null
  notice: Notice | null
  zoom: number
  minimap: boolean
  debug: boolean
  /** a modal or text field owns the keyboard */
  inputLocked: boolean
  touch: boolean
  announce: string
  /** live campus connection */
  online: 'connecting' | 'online' | 'offline'
  peerCount: number
  /** other people per room */
  roomPeople: Record<string, number>
  /** running calls by room id, as the world server reports them */
  calls: Record<string, CallState>
  /** room whose call I am in */
  inCall: string | null
  /** the seat I start at next time */
  spawnSeat: { id: string; label: string } | null
}

export const initialWorldUI: WorldUI = {
  status: 'loading',
  progress: 0,
  error: null,
  mapVersion: null,
  zoneId: 'gate',
  zoneName: 'Main Gate',
  roomId: null,
  roomName: null,
  roomCapacity: null,
  seatPrompt: null,
  sitting: null,
  routing: null,
  notice: null,
  zoom: 2,
  minimap: true,
  debug: false,
  inputLocked: false,
  touch: false,
  announce: '',
  online: 'connecting',
  peerCount: 0,
  roomPeople: {},
  calls: {},
  inCall: null,
  spawnSeat: null,
}
