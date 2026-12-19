// Campus map manifest types and decoding. Shared by web client, world server, tests and audits.

export type Facing = 'down' | 'left' | 'right' | 'up'
export type Rect = [x: number, y: number, w: number, h: number]

export interface RoomDef {
  id: string
  name: string
  sign: string
  sourceName: string
  sourceSlug: string
  kind: 'builder' | 'pod' | 'office' | 'lounge' | 'lab'
  activity: string
  audio: 'room' | 'quiet' | 'open'
  capacity: number | null
  capacityNote: string
  staffAllowance: number
  origin: [number, number]
  size: [number, number]
  bounds: Rect
  interior: Rect
  door: { x: number; y: number; threshold: Rect }
  inside: [number, number]
  outside: [number, number]
  seatCount: number
}

export interface SeatDef {
  id: string
  room: string
  kind: 'desk' | 'lounge'
  x: number
  y: number
  facing: Facing
  specified: boolean
}

export interface ZoneDef {
  id: string
  name: string
  kind: 'room' | 'threshold' | 'gate' | 'quad' | 'garden' | 'court' | 'corridor'
  audio: 'room' | 'quiet' | 'open'
  rect?: Rect
  ellipse?: [cx: number, cy: number, rx: number, ry: number]
  room?: string
  priority: number
}

export interface OccluderDef {
  room: string
  x: number
  y: number
  w: number
  h: number
  sortY: number
  ax: number
  ay: number
}

export interface CampusManifest {
  schema: 1
  version: string
  generator: string
  size: [number, number]
  cell: number
  grid: { width: number; height: number; encoding: 'bitpack-lsb-base64'; blocked: string }
  foot: { halfWidth: number; halfHeight: number }
  spawn: { x: number; y: number; facing: Facing }
  gate: { point: { x: number; y: number }; passage: Rect; archBottomY: number; pillarsSortY: number }
  rooms: RoomDef[]
  seats: SeatDef[]
  zones: ZoneDef[]
  landmarks: { id: string; name: string; goal: [number, number] }[]
  interaction: { seatRadius: number; nearbyOffer: number; nearbyLeave: number; dwellMs: number }
  images: {
    chunkSize: number
    chunks: { i: number; j: number; url: string }[]
    minimap: string
    outdoorSprites: Record<string, string>
    occluderAtlas: { url: string; width: number; height: number }
    thumbnails: Record<string, string>
  }
  outdoors: [stem: string, x: number, y: number, sortY: number][]
  occluders: OccluderDef[]
  signage: { gate: string; reconciliation: string }
  counts: { rooms: number; seats: number; specifiedSeats: number; deskSeats: number; loungeSeats: number }
}

export interface CampusMap {
  manifest: CampusManifest
  width: number
  height: number
  cell: number
  gw: number
  gh: number
  /** 1 = blocked, 0 = walkable; row-major gw × gh */
  blocked: Uint8Array
  roomsById: Map<string, RoomDef>
  seatsById: Map<string, SeatDef>
  zonesByPriority: ZoneDef[]
}

function decodeBase64(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  }
  // Node without atob (very old); kept for completeness
  return new Uint8Array((globalThis as unknown as { Buffer: { from(s: string, e: string): Uint8Array } }).Buffer.from(b64, 'base64'))
}

export class MapValidationError extends Error {}

export function loadCampus(manifest: CampusManifest): CampusMap {
  if (manifest.schema !== 1) throw new MapValidationError(`Unsupported map schema ${String(manifest.schema)}`)
  const { width: gw, height: gh } = manifest.grid
  const bits = decodeBase64(manifest.grid.blocked)
  if (bits.length !== Math.ceil((gw * gh) / 8)) throw new MapValidationError('Collision grid size mismatch')
  const blocked = new Uint8Array(gw * gh)
  for (let k = 0; k < blocked.length; k++) blocked[k] = (bits[k >> 3]! >> (k & 7)) & 1
  return {
    manifest,
    width: manifest.size[0],
    height: manifest.size[1],
    cell: manifest.cell,
    gw,
    gh,
    blocked,
    roomsById: new Map(manifest.rooms.map((r) => [r.id, r])),
    seatsById: new Map(manifest.seats.map((s) => [s.id, s])),
    zonesByPriority: [...manifest.zones].sort((a, b) => b.priority - a.priority),
  }
}
