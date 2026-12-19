import { createHash } from 'node:crypto'
import { DISPLAY_NAME, Role } from '@huddle/protocol'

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
  role: Role
  label: string
}

export const DEV_GUEST_COOKIE = 'huddle_dev_guest'
/** name and avatar the guest picked in Edit profile (development only) */
export const DEV_PROFILE_COOKIE = 'huddle_dev_profile'
/** role picked in the development role switch (development only) */
export const DEV_ROLE_COOKIE = 'huddle_dev_role'
export const AVATARS = 340

// synthetic names only
const ADJ = ['Curious', 'Sunny', 'Quiet', 'Brave', 'Nimble', 'Lucky', 'Gentle', 'Bright', 'Clever', 'Merry', 'Calm', 'Swift']
const ANIMAL = ['Otter', 'Heron', 'Lynx', 'Panda', 'Robin', 'Gecko', 'Koala', 'Finch', 'Badger', 'Marten', 'Ibis', 'Wombat']

export function devIdentityAvailable(): boolean {
  return process.env.NODE_ENV !== 'production'
}

export function devGuest(id: string, over: { profile?: string; role?: string } = {}): DevIdentity {
  const h = createHash('sha256').update(id).digest()
  const picked = parseProfile(over.profile)
  const role = Role.safeParse(over.role)
  return {
    kind: 'development',
    id: `dev:${id}`,
    displayName: picked?.name ?? `${ADJ[h[0]! % ADJ.length]} ${ANIMAL[h[1]! % ANIMAL.length]}`,
    avatarIndex: picked?.avatar ?? h.readUInt16BE(2) % AVATARS,
    role: role.success ? role.data : 'member',
    label: 'Development identity · this browser only',
  }
}

export const validGuestId = (v: string | undefined): v is string => !!v && /^[a-f0-9]{24}$/.test(v)

export interface ProfileInput { name: string; avatar: number }

/** validate an Edit profile submission; the same rules apply to real accounts later */
export function validProfile(v: unknown): ProfileInput | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const name = DISPLAY_NAME.safeParse(o.name)
  const avatar = typeof o.avatar === 'number' && Number.isInteger(o.avatar) && o.avatar >= 0 && o.avatar < AVATARS ? o.avatar : null
  return name.success && avatar != null ? { name: name.data, avatar } : null
}
export const encodeProfile = (p: ProfileInput) => Buffer.from(JSON.stringify(p)).toString('base64url')
function parseProfile(raw: string | undefined): ProfileInput | null {
  if (!raw) return null
  try { return validProfile(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))) } catch { return null }
}
