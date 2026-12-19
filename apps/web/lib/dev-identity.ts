import { createHash } from 'node:crypto'

/**
 * Development-only identity adapter. Each browser gets its own guest, labelled in the UI,
 * so two windows are two people. Impossible to enable in production: every caller checks
 * devIdentityAvailable() and production builds refuse dev tickets on the world server too.
 */
export interface DevIdentity {
  kind: 'development'
  id: string
  displayName: string
  avatarIndex: number
  label: string
}

export const DEV_GUEST_COOKIE = 'huddle_dev_guest'
const AVATARS = 340

// synthetic names only
const ADJ = ['Curious', 'Sunny', 'Quiet', 'Brave', 'Nimble', 'Lucky', 'Gentle', 'Bright', 'Clever', 'Merry', 'Calm', 'Swift']
const ANIMAL = ['Otter', 'Heron', 'Lynx', 'Panda', 'Robin', 'Gecko', 'Koala', 'Finch', 'Badger', 'Marten', 'Ibis', 'Wombat']

export function devIdentityAvailable(): boolean {
  return process.env.NODE_ENV !== 'production'
}

export function devGuest(id: string): DevIdentity {
  const h = createHash('sha256').update(id).digest()
  return {
    kind: 'development',
    id: `dev:${id}`,
    displayName: `${ADJ[h[0]! % ADJ.length]} ${ANIMAL[h[1]! % ANIMAL.length]}`,
    avatarIndex: h.readUInt16BE(2) % AVATARS,
    label: 'Development identity · this browser only',
  }
}

export const validGuestId = (v: string | undefined): v is string => !!v && /^[a-f0-9]{24}$/.test(v)
