// Authored collision, zone and seat geometry for the Zenith campus (V3 art).
// Everything here is in native map pixels. Numbers trace the drawing code in
// assets/zenith (campus.py / spaces.py); keep this file as the single place
// where geometry is authored so revisions stay reviewable.

export const CELL = 4 // collision cell size in px
export const MAP = 4096

/** Stable internal IDs. Display names can change; IDs must not.
 *  2026-12-18: Leighton is displayed as LeCun and Bencho as Bengio (owner decision);
 *  ids stay leighton / bencho and the signs are revised by assets/revisions/signs. */
export const ROOM_IDS = {
  Leighton: { id: 'leighton', name: 'LeCun', kind: 'builder', capacity: 100, activity: 'Building, lectures, team tables', audio: 'room' },
  Bencho: { id: 'bencho', name: 'Bengio', kind: 'builder', capacity: 100, activity: 'Building, lectures, team tables', audio: 'room' },
  Hinton: { id: 'hinton', name: 'Hinton', kind: 'builder', capacity: 100, activity: 'Building, lectures, team tables', audio: 'room' },
  'Focus Pod 1': { id: 'focus-pod-1', name: 'Focus Pod 1', kind: 'pod', capacity: 30, activity: 'Quiet study, opt-in conversation', audio: 'quiet' },
  'Focus Pod 2': { id: 'focus-pod-2', name: 'Focus Pod 2', kind: 'pod', capacity: 30, activity: 'Quiet study, opt-in conversation', audio: 'quiet' },
  'Focus Pod 3': { id: 'focus-pod-3', name: 'Focus Pod 3', kind: 'pod', capacity: 30, activity: 'Quiet study, opt-in conversation', audio: 'quiet' },
  'Focus Pod 4': { id: 'focus-pod-4', name: 'Focus Pod 4', kind: 'pod', capacity: 30, activity: 'Quiet study, opt-in conversation', audio: 'quiet' },
  // Source artwork calls this "Zenith Office"; the product and its sign say Main Office.
  'Zenith Office': { id: 'main-office', name: 'Main Office', kind: 'office', capacity: null, activity: 'Reception and private appointments', audio: 'room' },
  'Innovation Lab': { id: 'innovation-lab', name: 'Innovation Lab', kind: 'lounge', capacity: null, activity: 'Lounge, games, casual conversation', audio: 'room' },
  'Neural Lab': { id: 'neural-lab', name: 'Neural Lab', kind: 'lab', capacity: null, activity: 'Compute demos and study groups', audio: 'room' },
  'Makers Lab': { id: 'makers-lab', name: 'Makers Lab', kind: 'lab', capacity: null, activity: 'Workshops and prototypes', audio: 'room' },
}

/** Sign text actually baked into V3 buildings.png (campus.py). */
export function signFor(sourceName) {
  return sourceName.replace('Zenith Office', 'Main Office').replace('Focus Pod ', 'Pod 0')
}

// Room shell, from spaces.py: top wall 0..62, side walls 9 px, bottom wall 13 px,
// exit gap w/2±47; campus.py adds door posts at cx-50 and cx+46 (5 px).
export const WALL_TOP = 62
export const WALL_SIDE = 9
export const WALL_BOTTOM = 13
export const DOOR_HALF = 44 // walkable half width of the exit gap (posts at ±45..±50)

// Props in rooms. Seats are walkable (you stand on the chair to sit).
export const SEAT_PROPS = /^(chair\d|beanbag\d)$/
// Wall-mounted, already inside the wall band.
export const WALL_PROPS = /^(window|print\d|whiteboard|toolboard)$/
// Tall props whose upper half is above the floor footprint.
export const HALF_FOOTPRINT = /^(plant\d|lamp)$/

/** Outdoor sprite footprints [dx, dy, w, h] or ellipse. */
export const OUTDOOR_FOOTPRINTS = {
  tree0: [[28, 76, 22, 12]],
  tree1: [[28, 76, 22, 12]],
  tree2: [[28, 76, 22, 12]],
  bench: [[0, 14, 72, 24]],
  lantern: [[4, 62, 16, 12]],
  flowerbed: [[0, 4, 92, 27]],
  fountain: [{ ellipse: [128, 131, 126, 92] }],
  'main-gate': [[0, 100, 66, 24], [362, 100, 66, 24]],
}
/** Sort line (feet y) of an outdoor sprite relative to its top-left. */
export const OUTDOOR_SORT = { tree0: 88, tree1: 88, tree2: 88, bench: 38, lantern: 74, flowerbed: 31, fountain: 220, 'main-gate': 124 }

// Ground features from campus.py
export const POND_ELLIPSES = [
  [772, 3481, 993, 194],
  [950, 3458, 410, 218],
  [1390, 3465, 345, 186],
]
export const POND_INSET = 8
export const BRIDGE = { deck: [1226, 3446, 80, 260], rails: [[1220, 3452, 6, 247], [1306, 3452, 6, 247]] }
export const FENCE_Y = 3930 // fence band starts (posts at 3920, rails to 3962)
export const GATE_PASSAGE = [1900, 3930, 296, 166] // between the gate pillars to the map edge
export const BORDER = { left: 64, right: 4032, top: 112 }

export const SPAWN = { x: 2048, y: 3872, facing: 'up' }
export const GATE_POINT = { x: 2048, y: 4000 }

/** Outdoor zones (priority after rooms and thresholds). */
export const OUTDOOR_ZONES = [
  { id: 'gate', name: 'Main Gate', kind: 'gate', audio: 'open', rect: [1880, 3780, 336, 316] },
  { id: 'quad', name: 'Fountain Quad', kind: 'quad', audio: 'open', ellipse: [2048, 2054, 241, 241] },
  { id: 'pond', name: 'Reflecting Pond', kind: 'garden', audio: 'open', rect: [700, 3452, 1100, 244] },
  { id: 'court', name: 'Court', kind: 'court', audio: 'open', rect: [2540, 3466, 694, 218] },
  { id: 'hall-north', name: 'North Hall', kind: 'corridor', audio: 'open', rect: [204, 1392, 3688, 128] },
  { id: 'hall-middle', name: 'Middle Hall', kind: 'corridor', audio: 'open', rect: [156, 2374, 3784, 128] },
  { id: 'hall-south', name: 'South Hall', kind: 'corridor', audio: 'open', rect: [156, 3246, 3784, 128] },
]

/** Directory landmarks with a walkable goal point. */
export const LANDMARKS = [
  { id: 'gate', name: 'Main Gate', goal: [2048, 3872] },
  { id: 'fountain', name: 'Fountain', goal: [2048, 2200] },
  { id: 'pond', name: 'Reflecting Pond', goal: [1266, 3420] },
  { id: 'court', name: 'Court', goal: [2880, 3720] },
]
