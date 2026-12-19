// Development-only identity adapter. Visible label in the UI; impossible to enable in production.
export interface DevIdentity {
  kind: 'development'
  displayName: string
  avatarIndex: number
  label: string
}

export function devIdentityAvailable(): boolean {
  return process.env.NODE_ENV !== 'production'
}

export function getDevIdentity(): DevIdentity | null {
  if (!devIdentityAvailable()) return null
  return { kind: 'development', displayName: 'Dev Guest', avatarIndex: 7, label: 'Development identity · local only' }
}
