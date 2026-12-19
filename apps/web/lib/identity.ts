import type { Role } from '@huddle/protocol'
import type { DevIdentity } from '@/lib/dev-identity'

/** A signed-in account. Decided on the server from the session cookie, never from the client. */
export interface AccountIdentity {
  kind: 'account'
  id: string
  displayName: string
  avatarIndex: number
  role: Role
  label: string
}

/** Whoever this browser is: a real account, or (development only) a labelled guest. */
export type Identity = AccountIdentity | DevIdentity
