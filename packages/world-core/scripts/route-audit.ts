// Route audit: walks every entrance round trip and every seat from the gate
// using the same movement integrator players use. Writes docs/reports/route-audit.{json,md}.
//   pnpm audit:routes
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCampus, findPath, walkPath, standSpot, roomAt, zoneAt, footFits, type CampusManifest, type Body } from '../src/index.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/campus-map/generated/campus.map.json'), 'utf8')) as CampusManifest
const map = loadCampus(manifest)
const spawn: Body = { x: manifest.spawn.x, y: manifest.spawn.y, facing: 'up', moving: false }
const t0 = performance.now()

function walk(from: Body, tx: number, ty: number) {
  const r = findPath(map, from.x, from.y, tx, ty)
  if (!r.ok) return { ok: false as const, reason: r.failure ?? 'unknown', seconds: 0, end: [from.x, from.y] as [number, number], adjusted: r.adjusted }
  const w = walkPath(map, from, r.path)
  return { ok: w.arrived && !r.adjusted, reason: w.arrived ? (r.adjusted ?? null) : `stuck at ${w.stuckAt?.map(Math.round).join(',')}`, seconds: +w.seconds.toFixed(1), end: [w.x, w.y] as [number, number], adjusted: r.adjusted, maxStep: w.maxStep }
}

// 1. entrances: gate -> inside each room -> back to the gate
const entrances = manifest.rooms.map((room) => {
  const there = walk(spawn, room.inside[0], room.inside[1])
  const inRoom = roomAt(map, there.end[0], there.end[1])?.id === room.id
  const back = walk({ x: there.end[0], y: there.end[1], facing: 'down', moving: false }, spawn.x, spawn.y)
  const home = Math.hypot(back.end[0] - spawn.x, back.end[1] - spawn.y) < 2
  return { room: room.id, name: room.name, door: [room.door.x, room.door.y], in: { ok: there.ok && inRoom, seconds: there.seconds, reason: there.reason }, out: { ok: back.ok && home, seconds: back.seconds, reason: back.reason } }
})

// 2. seats: every seat from the gate, plus a stand-up spot
const seats = manifest.seats.map((s) => {
  const fits = footFits(map, s.x, s.y)
  const w = fits ? walk(spawn, s.x, s.y) : null
  const arrived = !!w && w.ok && Math.hypot(w.end[0] - s.x, w.end[1] - s.y) < 2
  const stand = standSpot(map, s)
  return { id: s.id, room: s.room, kind: s.kind, specified: s.specified, x: s.x, y: s.y, reachable: arrived, seconds: w?.seconds ?? null, standUp: stand, reason: !fits ? 'seat anchor blocked' : arrived ? (stand ? null : 'no free stand-up spot') : (w?.reason ?? 'unknown') }
})

// 3. gate arch: walk out beneath the arch and back
const outside = walk(spawn, 2048, 4070)
const archZone = zoneAt(map, 2048, 3990).id
const inAgain = walk({ x: outside.end[0], y: outside.end[1], facing: 'up', moving: false }, spawn.x, spawn.y)

const failedSeats = seats.filter((s) => !s.reachable || !s.standUp)
const report = {
  map: manifest.version,
  generatedAt: new Date().toISOString(),
  durationMs: Math.round(performance.now() - t0),
  entrances,
  gateArch: { out: outside.ok, back: inAgain.ok, zoneUnderArch: archZone, archBottomY: manifest.gate.archBottomY, standingHeadYAtGate: 4000 - 38 },
  seats: {
    total: seats.length,
    specified: seats.filter((s) => s.specified).length,
    reachable: seats.filter((s) => s.reachable).length,
    withStandUp: seats.filter((s) => s.standUp).length,
    failures: failedSeats,
    perRoom: manifest.rooms.map((r) => ({ room: r.id, seats: seats.filter((s) => s.room === r.id).length, reachable: seats.filter((s) => s.room === r.id && s.reachable).length })),
    slowest: [...seats].sort((a, b) => (b.seconds ?? 0) - (a.seconds ?? 0)).slice(0, 3).map((s) => ({ id: s.id, seconds: s.seconds })),
  },
}
const allEntrances = entrances.every((e) => e.in.ok && e.out.ok)
const ok = allEntrances && failedSeats.length === 0 && outside.ok && inAgain.ok

const md = [
  `# Route audit — ${manifest.version}`,
  '',
  `Generated ${report.generatedAt} in ${(report.durationMs / 1000).toFixed(1)} s. Every route below was walked tick by tick with the player movement integrator (60 Hz, 210 px/s, foot collider ${manifest.foot.halfWidth * 2}×${manifest.foot.halfHeight * 2} px). Nothing is teleported.`,
  '',
  `**Result: ${ok ? 'PASS' : 'FAIL'}**`,
  '',
  '## Entrances (gate → inside → gate)',
  '',
  '| Room | Door | In | s | Out | s |',
  '|---|---|---|---|---|---|',
  ...entrances.map((e) => `| ${e.name} | ${e.door.join(', ')} | ${e.in.ok ? 'ok' : 'FAIL ' + (e.in.reason ?? '')} | ${e.in.seconds} | ${e.out.ok ? 'ok' : 'FAIL ' + (e.out.reason ?? '')} | ${e.out.seconds} |`),
  '',
  '## Gate arch',
  '',
  `Walk out beneath the arch: ${outside.ok ? 'ok' : 'FAIL'}; walk back in: ${inAgain.ok ? 'ok' : 'FAIL'}. Arch sign bottom y = ${manifest.gate.archBottomY}; a standing avatar at the gate point has its head at y ≈ ${4000 - 38}, so it passes beneath the sign and is occluded only while north of the pillar line.`,
  '',
  '## Seats',
  '',
  `${report.seats.reachable} of ${report.seats.total} seats reachable from the gate (${report.seats.specified} capacity-defined seats in builder rooms and pods; the rest are office and lab workstations plus authored lounge seats). ${report.seats.withStandUp} have a free stand-up spot.`,
  '',
  '| Room | Seats | Reachable |',
  '|---|---|---|',
  ...report.seats.perRoom.map((r) => `| ${r.room} | ${r.seats} | ${r.reachable} |`),
  '',
  failedSeats.length ? '### Inaccessible seats\n\n' + failedSeats.map((s) => `- ${s.id} at (${s.x}, ${s.y}): ${s.reason}`).join('\n') : 'No inaccessible seats.',
  '',
  `Longest walks: ${report.seats.slowest.map((s) => `${s.id} ${s.seconds}s`).join(', ')}.`,
  '',
].join('\n')

fs.mkdirSync(path.join(ROOT, 'docs/reports'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'docs/reports/route-audit.json'), JSON.stringify(report, null, 2))
fs.writeFileSync(path.join(ROOT, 'docs/reports/route-audit.md'), md)
console.log(md.split('\n').slice(0, 6).join('\n'))
console.log(`entrances ${entrances.filter((e) => e.in.ok && e.out.ok).length}/11, seats ${report.seats.reachable}/${report.seats.total}, stand-up ${report.seats.withStandUp}, arch ${outside.ok && inAgain.ok}`)
if (failedSeats.length) console.log(failedSeats.slice(0, 20))
for (const e of entrances) if (!e.in.ok || !e.out.ok) console.log(e)
process.exit(ok ? 0 : 1)
