'use client'
import { Application, Assets, Container, Graphics, Rectangle, Sprite, Texture, TextureStyle, type Ticker } from 'pixi.js'
import {
  loadCampus, step, findPath, steer, zoneAt, roomAt, seatNear, standSpot, footFits, SIM_HZ, WALK_SPEED,
  type Body, type CampusManifest, type CampusMap, type Facing, type SeatDef,
} from '@huddle/world-core'
import type { Ack, Peer, PeerMove, Spawn } from '@huddle/protocol'
import type { Store, WorldUI } from '../store'
import { KeyboardInput } from './input'
import { play } from '../sfx'
import { MAKER } from './maker'

export const ZOOMS = [0.5, 1, 2, 3] as const
const FACING_ROW: Record<Facing, number> = { down: 0, left: 1, right: 2, up: 3 }
const FRAME_MS = 120
const DT = 1 / SIM_HZ

export interface EngineOptions {
  avatarSheet: string
  displayName: string
  /** start at night (dark theme) */
  night?: boolean
  /** where the world server placed you (seat or gate); without it, the gate */
  spawn?: Spawn
}

/** what the engine needs from the world server; absent when exploring offline */
export interface EngineNet {
  move(m: { x: number; y: number; facing: Facing; moving: boolean }): void
  claimSeat(seat: string): Promise<Ack>
  releaseSeat(): void
}

interface Remote {
  id: string
  name: string
  sprite: Sprite
  frames: Texture[][] | null
  x: number; y: number; tx: number; ty: number
  facing: Facing
  moving: boolean
  seat: string | null
  animT: number
  tag: HTMLDivElement
}

type Listener = (p: { x: number; y: number; facing: Facing }) => void

/**
 * Client world. Owns Pixi, the fixed-step simulation, camera and input.
 * React reads coarse state from the store; per-frame work never touches React.
 */
export class CampusEngine {
  app = new Application()
  map!: CampusMap
  body: Body = { x: 0, y: 0, facing: 'up', moving: false }
  private prev = { x: 0, y: 0 }
  private acc = 0
  private path: [number, number][] = []
  private sitOnArrival: SeatDef | null = null
  private sitting: SeatDef | null = null
  private cam = { x: 0, y: 0 }
  private world = new Container()
  private sorted = new Container()
  private overlay = new Container()
  private avatar!: Sprite
  private frames: Texture[][] = []
  private animT = 0
  private marker = new Graphics()
  private markerT = -1
  private markerKind: 'go' | 'fail' = 'go'
  private markerPos = { x: 0, y: 0 }
  private debugLayer = new Container()
  private debugFoot = new Graphics()
  private cullables: Sprite[] = []
  private keyboard: KeyboardInput
  private joy = { dx: 0, dy: 0 }
  private listeners = new Set<Listener>()
  private lastUi = 0
  private lastZone = ''
  private lastRoom: string | null = null
  private destroyed = false
  private noticeId = 0
  private tagEl: HTMLElement | null = null
  private versionTimer: ReturnType<typeof setInterval> | null = null
  private pointerDown: { x: number; y: number; id: number } | null = null
  // ---- feel: smooth zoom, intro, dust, squash, ripples ----
  private viewZoom = 2
  private reduced = false
  private intro = 0
  private lastCol = 0
  private squashT = -1
  private fx = new Graphics()
  private puffs: { x: number; y: number; t: number; dx: number }[] = []
  private ripples: { x: number; y: number; t: number; color: number }[] = []
  // ---- night (dark theme): multiply dusk + additive lamp, room and player light ----
  private night = 0
  private nightTarget = 0
  private nightShade = new Sprite(Texture.WHITE)
  private lights = new Container()
  private playerLight!: Sprite
  fps = 0
  // ---- multiplayer ----
  private net: EngineNet | null = null
  /** seat id → person (other people only) */
  private occupied = new Map<string, string>()
  private remotes = new Map<string, Remote>()
  private tagLayer: HTMLElement | null = null
  private maker: { sprite: Sprite; tag: HTMLDivElement; frames: Texture[][] | null; x: number; y: number; near: boolean } | null = null
  private sent = { x: -1, y: -1, moving: false, facing: '' as string, at: 0 }
  private claiming = false

  constructor(private host: HTMLElement, private store: Store<WorldUI>, private opts: EngineOptions) {
    this.keyboard = new KeyboardInput({
      isLocked: () => this.store.get().inputLocked || this.store.get().status !== 'ready',
      onAction: (a) => this.action(a),
      onMoveStart: () => this.cancelRoute(),
    })
  }

  // ---------- lifecycle ----------
  async init() {
    TextureStyle.defaultOptions.scaleMode = 'nearest'
    const current = (await fetch('/campus/current.json', { cache: 'no-store' }).then((r) => {
      if (!r.ok) throw new Error(`Map index unavailable (${r.status})`)
      return r.json()
    })) as { version: string; manifest: string }
    const manifest = (await fetch(current.manifest).then((r) => {
      if (!r.ok) throw new Error(`Map ${current.version} unavailable (${r.status})`)
      return r.json()
    })) as CampusManifest
    if (manifest.schema !== 1 || manifest.version !== current.version) {
      this.store.set({ status: 'reload', error: 'This campus map version is not supported by the page you have open.' })
      return
    }
    this.map = loadCampus(manifest)
    this.store.set({ mapVersion: manifest.version, progress: 0.15 })

    await this.app.init({
      resizeTo: this.host,
      background: this.opts.night ? '#2f4a34' : '#8fc46f',
      antialias: false,
      roundPixels: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
      preference: 'webgl',
    })
    if (this.destroyed) return
    const canvas = this.app.canvas
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'application')
    canvas.setAttribute('aria-label', 'Campus map. Walk with arrow keys or W A S D. Press E to sit or stand. Press slash to search places.')
    canvas.style.outline = 'none'
    canvas.style.touchAction = 'none'
    canvas.dataset.testid = 'campus-canvas'
    this.host.prepend(canvas)

    const urls = [
      ...manifest.images.chunks.map((c) => c.url),
      ...Object.values(manifest.images.outdoorSprites),
      manifest.images.occluderAtlas.url,
      this.opts.avatarSheet,
    ]
    const tex = (await Assets.load(urls, (p) => this.store.set({ progress: 0.15 + p * 0.8 }))) as Record<string, Texture>
    if (this.destroyed) return

    // ground + buildings, composited once by the pipeline and split into chunks
    const ground = new Container()
    for (const c of manifest.images.chunks) {
      const s = new Sprite(tex[c.url])
      s.position.set(c.i * manifest.images.chunkSize, c.j * manifest.images.chunkSize)
      ground.addChild(s)
    }
    this.world.addChild(ground)

    // y-sorted layer: outdoor sprites, furniture occluders, avatars
    this.sorted.sortableChildren = true
    for (const [stem, x, y, sortY] of manifest.outdoors) {
      const s = new Sprite(tex[manifest.images.outdoorSprites[stem]!])
      s.position.set(x, y)
      s.zIndex = sortY
      this.sorted.addChild(s)
      this.cullables.push(s)
    }
    const atlas = tex[manifest.images.occluderAtlas.url]!
    for (const o of manifest.occluders) {
      const s = new Sprite(new Texture({ source: atlas.source, frame: new Rectangle(o.ax, o.ay, o.w, o.h) }))
      s.position.set(o.x, o.y)
      s.zIndex = o.sortY
      this.sorted.addChild(s)
      this.cullables.push(s)
    }
    const sheet = tex[this.opts.avatarSheet]!
    for (let row = 0; row < 4; row++) {
      this.frames[row] = []
      for (let col = 0; col < 4; col++) this.frames[row]![col] = new Texture({ source: sheet.source, frame: new Rectangle(col * 32, row * 40, 32, 40) })
    }
    this.avatar = new Sprite(this.frames[FACING_ROW.up]![0])
    this.avatar.anchor.set(16 / 32, 38 / 40)
    this.sorted.addChild(this.avatar)
    this.world.addChild(this.fx)
    this.world.addChild(this.sorted)

    this.world.addChild(this.overlay)
    this.overlay.addChild(this.marker)
    this.debugLayer.visible = false
    this.debugLayer.addChild(this.buildCollisionSprite(), this.debugFoot)
    this.overlay.addChild(this.debugLayer)
    this.app.stage.addChild(this.world)
    this.buildNight()

    // spawn where the world server put us (a seat or the gate), else just inside the gate
    const sp = this.opts.spawn ?? { ...manifest.spawn, seat: null }
    this.body = { x: sp.x, y: sp.y, facing: sp.facing, moving: false }
    this.prev = { x: sp.x, y: sp.y }
    this.cam = { x: sp.x, y: sp.y - 120 }
    const spawnSeat = sp.seat ? manifest.seats.find((q) => q.id === sp.seat) : undefined
    if (spawnSeat) {
      this.sitting = spawnSeat
      this.store.set({ sitting: { id: spawnSeat.id, label: this.seatLabel(spawnSeat) } })
    }

    this.keyboard.attach(canvas)
    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointerup', this.onPointerUp)
    canvas.addEventListener('wheel', this.onWheel, { passive: false })
    window.addEventListener('blur', this.stopAll)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.app.ticker.add(this.tick)

    const touch = matchMedia('(pointer: coarse)').matches
    const narrow = window.innerWidth < 640
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    // intro: the camera settles from a wider view onto you (skipped under reduced motion)
    this.viewZoom = this.reduced ? 2 : 0.9
    this.intro = this.reduced ? -1 : 0
    this.store.set({ status: 'ready', progress: 1, touch, zoom: narrow ? 2 : 2, minimap: !narrow })
    this.updateZone(true)
    canvas.focus({ preventScroll: true })

    // a map revision while the page is open moves to a safe reload state
    this.versionTimer = setInterval(async () => {
      try {
        const c = await fetch('/campus/current.json', { cache: 'no-store' }).then((r) => r.json())
        if (c.version !== this.map.manifest.version) {
          this.stopAll()
          this.store.set({ status: 'reload', error: 'The campus map was updated. Reload to walk the new version.' })
        }
      } catch { /* offline: keep walking locally */ }
    }, 60_000)
  }

  destroy() {
    this.destroyed = true
    this.maker?.tag.remove()
    if (this.versionTimer) clearInterval(this.versionTimer)
    this.keyboard.detach()
    window.removeEventListener('blur', this.stopAll)
    document.removeEventListener('visibilitychange', this.onVisibility)
    try {
      this.app.canvas?.removeEventListener('pointerdown', this.onPointerDown)
      this.app.canvas?.removeEventListener('pointerup', this.onPointerUp)
      this.app.canvas?.removeEventListener('wheel', this.onWheel)
      this.app.destroy(true, { children: true })
    } catch { /* init may not have finished */ }
  }

  setNameTag(el: HTMLElement | null) { this.tagEl = el }
  setTagLayer(el: HTMLElement | null) { this.tagLayer = el }
  setNet(net: EngineNet | null) { this.net = net }

  /** is a seat held by someone else */
  isTaken = (id: string) => this.occupied.has(id)
  get mySeat() { return this.sitting?.id ?? null }

  // ---------- multiplayer: applying what the server decided ----------
  setSeat(seat: string, by: string | null, me: string) {
    if (by === me) return
    if (by) this.occupied.set(seat, by)
    else this.occupied.delete(seat)
  }
  resetSeats(all: Record<string, string>, me: string) {
    this.occupied.clear()
    for (const [seat, by] of Object.entries(all)) if (by !== me) this.occupied.set(seat, by)
  }
  /** the server refused a move: go back to where it last agreed */
  corrections = 0
  correct(x: number, y: number, facing: Facing) {
    this.corrections++
    this.cancelRoute()
    if (this.sitting) this.standInPlace(false)
    this.body = { x, y, facing, moving: false }
    this.prev = { x, y }
  }
  addPeer(p: Peer) {
    if (this.remotes.has(p.id)) this.removePeer(p.id)
    const sprite = new Sprite(Texture.EMPTY)
    sprite.anchor.set(16 / 32, 38 / 40)
    sprite.position.set(p.x, p.y)
    this.sorted.addChild(sprite)
    const tag = document.createElement('div')
    tag.className = 'name-tag peer-tag'
    tag.setAttribute('aria-hidden', 'true')
    tag.textContent = p.name
    this.tagLayer?.appendChild(tag)
    const r: Remote = { id: p.id, name: p.name, sprite, frames: null, x: p.x, y: p.y, tx: p.x, ty: p.y, facing: p.facing, moving: p.moving, seat: p.seat, animT: 0, tag }
    this.remotes.set(p.id, r)
    if (p.seat) this.occupied.set(p.seat, p.id)
    const url = `/avatars/v2/sheets/${p.avatar}.png`
    void Assets.load<Texture>(url).then((sheet) => {
      if (!this.remotes.has(p.id) || this.destroyed) return
      r.frames = []
      for (let row = 0; row < 4; row++) {
        r.frames[row] = []
        for (let col = 0; col < 4; col++) r.frames[row]![col] = new Texture({ source: sheet.source, frame: new Rectangle(col * 32, row * 40, 32, 40) })
      }
    }).catch(() => { /* keep the tag even if the sheet fails */ })
  }
  /** the maker by the fountain: an open spot near the landmark, facing whoever walks up */
  addMaker() {
    if (this.maker || !this.map) return
    const l = this.map.manifest.landmarks.find((m) => m.id === MAKER.landmark)
    if (!l) return
    const [gx, gy] = [l.goal[0] + MAKER.offset[0], l.goal[1] + MAKER.offset[1]]
    let spot: [number, number] | null = null
    for (let d = 0; d <= 96 && !spot; d += 8) {
      for (let a = 0; a < 16 && !spot; a++) {
        const x = Math.round(gx + Math.cos((a / 16) * Math.PI * 2) * d), y = Math.round(gy + Math.sin((a / 16) * Math.PI * 2) * d)
        if (footFits(this.map, x, y)) spot = [x, y]
        if (d === 0) break
      }
    }
    const [x, y] = spot ?? [l.goal[0], l.goal[1]]
    const sprite = new Sprite(Texture.EMPTY)
    sprite.anchor.set(16 / 32, 38 / 40)
    sprite.position.set(x, y)
    sprite.zIndex = y
    this.sorted.addChild(sprite)
    const tag = document.createElement('div')
    tag.className = 'name-tag peer-tag maker-tag'
    tag.setAttribute('aria-hidden', 'true')
    tag.textContent = MAKER.name
    this.tagLayer?.appendChild(tag)
    this.maker = { sprite, tag, frames: null, x, y, near: false }
    void Assets.load<Texture>(MAKER.sheet).then((sheet) => {
      if (!this.maker || this.destroyed) return
      this.maker.frames = [0, 1, 2, 3].map((row) => [0, 1, 2, 3].map((col) => new Texture({ source: sheet.source, frame: new Rectangle(col * 32, row * 40, 32, 40) })))
      sprite.texture = this.maker.frames[0]![0]!
    }).catch(() => {})
  }

  removePeer(id: string) {
    const r = this.remotes.get(id)
    if (!r) return
    r.sprite.destroy()
    r.tag.remove()
    this.remotes.delete(id)
    for (const [seat, by] of this.occupied) if (by === id) this.occupied.delete(seat)
  }
  clearPeers() { for (const id of [...this.remotes.keys()]) this.removePeer(id) }
  movePeers(batch: PeerMove[]) {
    for (const m of batch) {
      const r = this.remotes.get(m.id)
      if (!r) continue
      r.tx = m.x; r.ty = m.y; r.facing = m.facing; r.moving = m.moving
      // a jump (seat snap, correction) is shown as a jump, not a slide across walls
      if (Math.hypot(r.tx - r.x, r.ty - r.y) > 160) { r.x = r.tx; r.y = r.ty }
    }
  }
  updatePeer(id: string, seat: string | null) {
    const r = this.remotes.get(id)
    if (r) r.seat = seat
  }
  /** a peer edited their profile */
  setPeerProfile(id: string, name: string, avatar: number) {
    const r = this.remotes.get(id)
    if (!r) return
    r.name = name
    r.tag.textContent = name
    void Assets.load<Texture>(`/avatars/v2/sheets/${avatar}.png`).then((sheet) => {
      if (this.remotes.get(id) !== r || this.destroyed) return
      r.frames = [0, 1, 2, 3].map((row) => [0, 1, 2, 3].map((col) => new Texture({ source: sheet.source, frame: new Rectangle(col * 32, row * 40, 32, 40) })))
    }).catch(() => { /* keep the old look */ })
  }
  /** you edited your profile: swap your own sprite sheet in place */
  async setMyAvatar(sheetUrl: string) {
    const sheet = await Assets.load<Texture>(sheetUrl)
    if (this.destroyed) return
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) this.frames[row]![col] = new Texture({ source: sheet.source, frame: new Rectangle(col * 32, row * 40, 32, 40) })
    this.avatar.texture = this.frames[FACING_ROW[this.body.facing]]![0]!
  }
  get peerCount() { return this.remotes.size }
  /** show a notice from outside the engine (world events, calls) */
  toast(kind: 'info' | 'error', text: string) { this.notify(kind, text) }
  /** remaining waypoints of the current walk, for the minimap */
  get route(): readonly [number, number][] { return this.path }

  onFrame(f: Listener) { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  focusCanvas() { this.app.canvas?.focus({ preventScroll: true }) }

  // ---------- commands (shared by keyboard, palette, directory, minimap) ----------
  walkTo(x: number, y: number, opts: { label?: string; sit?: SeatDef } = {}) {
    if (!this.map) return false
    if (this.sitting) this.standInPlace()
    const r = findPath(this.map, this.body.x, this.body.y, x, y)
    if (!r.ok || !r.goal) {
      this.cancelRoute()
      this.showMarker(x, y, 'fail')
      this.notify('error', r.message)
      return false
    }
    this.path = r.path
    this.sitOnArrival = opts.sit ?? null
    this.showMarker(r.goal[0], r.goal[1], 'go')
    play('marker')
    if (r.adjusted) this.notify('info', r.message)
    this.store.set({ routing: { label: opts.label ?? 'destination' }, seatPrompt: null })
    if (opts.label) this.announce(`Walking to ${opts.label}.`)
    return true
  }

  /** walk up to someone: just in front of them, or the nearest spot the path can reach */
  walkToPeer(id: string) {
    const r = this.remotes.get(id)
    if (!r) { this.notify('info', 'They just left.'); return false }
    return this.walkTo(r.x, r.y + 18, { label: r.name })
  }

  walkToRoom(id: string) {
    const room = this.map.roomsById.get(id)
    if (!room) return
    this.walkTo(room.inside[0], room.inside[1], { label: room.name })
  }

  walkToLandmark(id: string) {
    const l = this.map.manifest.landmarks.find((m) => m.id === id)
    if (l) this.walkTo(l.goal[0], l.goal[1], { label: l.name })
  }

  /** Nearest free seat in a room (single-player for now; the world server will own reservations). */
  walkToFreeSeat(roomId: string) {
    const seats = this.map.manifest.seats.filter((s) => s.room === roomId)
    seats.sort((a, b) => Math.hypot(a.x - this.body.x, a.y - this.body.y) - Math.hypot(b.x - this.body.x, b.y - this.body.y))
    const seat = seats.find((s) => s.id !== this.sitting?.id && !this.occupied.has(s.id))
    if (!seat) return this.notify('error', seats.length ? 'Every seat in that room is taken.' : 'That room has no seats.')
    this.walkTo(seat.x, seat.y, { label: this.seatLabel(seat), sit: seat })
  }

  toggleSit() {
    if (this.sitting) return this.standUp()
    const seat = seatNear(this.map, this.body.x, this.body.y, undefined, this.isTaken)
    if (!seat) return this.notify('info', seatNear(this.map, this.body.x, this.body.y) ? 'That seat is taken. Try another chair.' : 'No seat within reach. Walk closer to a chair.')
    if (Math.hypot(seat.x - this.body.x, seat.y - this.body.y) < 2) return this.sit(seat)
    this.walkTo(seat.x, seat.y, { sit: seat })
  }

  recenter() {
    this.cam = { x: this.body.x, y: this.body.y }
    this.announce(`Centered on you in ${this.store.get().zoneName}.`)
  }

  setZoom(z: number) {
    const zoom = ZOOMS.reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a))
    if (zoom !== this.store.get().zoom) play('zoom')
    this.store.set({ zoom })
  }
  zoomBy(dir: 1 | -1) {
    const i = ZOOMS.indexOf(this.store.get().zoom as (typeof ZOOMS)[number])
    this.setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]!)
  }

  setJoystick(dx: number, dy: number) {
    if ((dx || dy) && !(this.joy.dx || this.joy.dy)) this.cancelRoute()
    this.joy = { dx, dy }
  }

  stopAll = () => {
    this.keyboard.clear()
    this.joy = { dx: 0, dy: 0 }
    this.cancelRoute()
  }

  seatLabel(s: SeatDef) {
    const room = this.map.roomsById.get(s.room)!
    const n = Number(s.id.split(':')[1]!.slice(1))
    return s.kind === 'desk' ? `${room.name} desk ${n}` : `${room.name} lounge seat ${n}`
  }

  // ---------- internals ----------
  private action(a: string) {
    switch (a) {
      case 'sit': return this.toggleSit()
      case 'debug': return this.store.set((s) => ({ debug: !s.debug }))
      case 'recenter': return this.recenter()
      case 'zoomIn': return this.zoomBy(1)
      case 'zoomOut': return this.zoomBy(-1)
      case 'minimap': return this.store.set((s) => ({ minimap: !s.minimap }))
      case 'cancel': return this.cancelRoute()
    }
  }

  private cancelRoute() {
    if (!this.path.length && !this.store.get().routing) return
    this.path = []
    this.sitOnArrival = null
    this.markerT = -1
    this.marker.clear()
    this.store.set({ routing: null })
  }

  private sit(seat: SeatDef) {
    if (this.occupied.has(seat.id)) return this.notify('info', 'Someone just sat there. Try another seat.')
    if (this.net) {
      if (this.claiming) return
      this.claiming = true
      void this.net.claimSeat(seat.id).then((r) => {
        this.claiming = false
        if (r.ok) this.seated(seat)
        else this.notify('info', r.reason)
      })
      return
    }
    this.seated(seat)
  }

  private seated(seat: SeatDef) {
    this.sitting = seat
    this.body = { x: seat.x, y: seat.y, facing: seat.facing, moving: false }
    const label = this.seatLabel(seat)
    this.store.set({ sitting: { id: seat.id, label }, seatPrompt: null })
    this.squashT = 0
    play('sit')
    this.announce(`Sitting at ${label}.`)
  }

  private standInPlace(tell = true) {
    this.sitting = null
    this.squashT = 0
    play('stand')
    this.store.set({ sitting: null })
    if (tell) this.net?.releaseSeat()
  }

  private standUp() {
    const seat = this.sitting
    if (!seat) return
    this.standInPlace()
    const spot = standSpot(this.map, seat)
    if (!spot) return this.notify('error', 'No free space to stand up into. Try again in a moment.')
    this.path = [spot]
    this.announce('Standing up.')
  }

  private notify(kind: 'info' | 'error', text: string) {
    this.store.set({ notice: { id: ++this.noticeId, kind, text } })
    if (kind === 'error') play('error')
    this.announce(text)
  }

  private announce(text: string) {
    this.store.set({ announce: text })
  }

  private showMarker(x: number, y: number, kind: 'go' | 'fail') {
    this.markerPos = { x, y }
    this.markerKind = kind
    this.markerT = 0
  }

  private screenToWorld(sx: number, sy: number) {
    const z = this.viewZoom
    return { x: (sx - this.world.position.x) / z, y: (sy - this.world.position.y) / z }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY, id: e.pointerId }
    if (e.pointerType === 'touch' && !this.store.get().touch) this.store.set({ touch: true })
    this.focusCanvas()
  }

  private onPointerUp = (e: PointerEvent) => {
    const d = this.pointerDown
    this.pointerDown = null
    if (!d || d.id !== e.pointerId || e.button > 0) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return
    const rect = this.app.canvas.getBoundingClientRect()
    const p = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
    // clicking a chair means "sit there"
    const seat = seatNear(this.map, p.x, p.y, 16)
    if (seat && this.occupied.has(seat.id)) this.notify('info', 'Someone is sitting there.')
    else if (seat) this.walkTo(seat.x, seat.y, { sit: seat })
    else this.walkTo(p.x, p.y)
  }

  private wheelAcc = 0
  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.wheelAcc += e.deltaY
    if (Math.abs(this.wheelAcc) > 60) {
      this.zoomBy(this.wheelAcc < 0 ? 1 : -1)
      this.wheelAcc = 0
    }
  }

  private onVisibility = () => {
    if (document.hidden) this.stopAll()
  }

  private lastTick = 0
  private tick = (_t: Ticker) => {
    // Pixi caps deltaMS at 100 ms; measure real elapsed time so a slow frame never slows walking.
    const now = performance.now()
    const raw = this.lastTick ? now - this.lastTick : 16.7
    this.lastTick = now
    const ms = Math.min(raw, 250)
    this.fps = this.fps * 0.9 + (1000 / Math.max(1, raw)) * 0.1
    this.acc += ms / 1000
    while (this.acc >= DT) {
      this.acc -= DT
      this.simulate()
    }
    this.render(ms, this.acc / DT)
  }

  private simulate() {
    this.prev = { x: this.body.x, y: this.body.y }
    const kb = this.keyboard.vector()
    let input = { dx: kb.dx + this.joy.dx, dy: kb.dy + this.joy.dy }
    const manual = input.dx !== 0 || input.dy !== 0
    if (manual && this.sitting) this.standInPlace()
    if (this.sitting) return
    let speed = WALK_SPEED
    if (!manual && this.path.length) {
      const s = steer(this.body.x, this.body.y, this.path)
      if (s.done) {
        this.arrive()
        input = { dx: 0, dy: 0 }
      } else {
        input = s
        const next = this.path[0]!
        speed = Math.min(WALK_SPEED, Math.hypot(next[0] - this.body.x, next[1] - this.body.y) / DT)
      }
    }
    const before = this.body
    this.body = step(this.map, this.body, input, DT, speed)
    // a route that stops making progress (someone/something in the way) ends with a reason
    if (!manual && this.path.length && this.body.x === before.x && this.body.y === before.y) {
      this.stuck++
      if (this.stuck > 45) {
        this.stuck = 0
        this.cancelRoute()
        this.notify('error', 'Something is blocking the way.')
      }
    } else this.stuck = 0
  }
  private stuck = 0

  private arrive() {
    const seat = this.sitOnArrival
    const label = this.store.get().routing?.label
    this.path = []
    this.sitOnArrival = null
    this.store.set({ routing: null })
    this.markerT = Math.max(this.markerT, 0.9)
    if (seat && Math.hypot(seat.x - this.body.x, seat.y - this.body.y) < 3) this.sit(seat)
    else if (label && label !== 'destination') { this.announce(`Arrived at ${label}.`); play('chime') }
    if (!this.reduced) this.ripples.push({ x: this.body.x, y: this.body.y, t: 0, color: 0x2f5bea })
  }

  private updateZone(force = false) {
    const z = zoneAt(this.map, this.body.x, this.body.y)
    const room = roomAt(this.map, this.body.x, this.body.y)
    if (!force && z.id === this.lastZone && (room?.id ?? null) === this.lastRoom) return
    const enteredRoom = room && room.id !== this.lastRoom
    const leftRoom = !room && this.lastRoom
    this.lastZone = z.id
    this.lastRoom = room?.id ?? null
    this.store.set({ zoneId: z.id, zoneName: room ? room.name : z.name, roomId: room?.id ?? null, roomName: room?.name ?? null, roomCapacity: room?.capacity ?? null })
    if (!force && enteredRoom) { this.announce(`Entered ${room.name}.`); play('enter') }
    else if (!force && leftRoom) { this.announce(`Left ${this.map.roomsById.get(leftRoom)?.name ?? 'the room'}.`); play('leave') }
  }

  private render(ms: number, alpha: number) {
    const ui = this.store.get()
    // zoom eases toward the chosen step (250 ms feel); the intro starts wider
    if (this.intro >= 0) {
      this.intro += ms / 1000
      if (this.intro > 2) this.intro = -1
    }
    const zk = this.reduced ? 1 : 1 - Math.exp(-ms / 1000 * (this.intro >= 0 ? 3.2 : 14))
    this.viewZoom += (ui.zoom - this.viewZoom) * zk
    if (Math.abs(ui.zoom - this.viewZoom) < 0.002) this.viewZoom = ui.zoom
    const zoom = this.viewZoom
    if (this.night !== this.nightTarget) {
      const nk = this.reduced ? 1 : 1 - Math.exp(-ms / 1000 * 6)
      this.night += (this.nightTarget - this.night) * nk
      if (Math.abs(this.nightTarget - this.night) < 0.002) this.night = this.nightTarget
      this.applyNight()
    }
    const x = this.prev.x + (this.body.x - this.prev.x) * alpha
    const y = this.prev.y + (this.body.y - this.prev.y) * alpha

    // avatar
    const moving = this.body.moving && !this.sitting
    this.animT = moving ? this.animT + ms : 0
    const col = moving ? Math.floor(this.animT / FRAME_MS) % 4 : 0
    this.avatar.texture = this.frames[FACING_ROW[this.body.facing]]![col]!
    const sitDrop = this.sitting ? 3 : 0
    this.avatar.position.set(Math.round(x), Math.round(y) + sitDrop)
    this.avatar.zIndex = y
    // footfalls on the contact frames: a soft tick and a little dust
    if (moving && col !== this.lastCol && (col === 1 || col === 3)) {
      play('step')
      if (!this.reduced && this.puffs.length < 12) this.puffs.push({ x: x + (col === 1 ? -3 : 3), y: y - 1, t: 0, dx: col === 1 ? -1 : 1 })
    }
    this.lastCol = col
    // squash on sit / stand: quick compress, springy settle (entrance-only overshoot)
    if (this.squashT >= 0 && !this.reduced) {
      this.squashT += ms / 1000
      const t = Math.min(1, this.squashT / 0.32)
      const k = Math.sin(t * Math.PI * 2.2) * (1 - t) * 0.12
      this.avatar.scale.set(1 + k * 0.6, 1 - k)
      if (t >= 1) { this.squashT = -1; this.avatar.scale.set(1, 1) }
    }
    // intro: fade the avatar in as the camera lands
    this.avatar.alpha = this.intro >= 0 ? Math.min(1, this.intro / 0.5) : 1
    this.drawFx(ms)

    // camera: smooth follow of the feet, clamped, pixel aligned
    const w = this.app.screen.width, h = this.app.screen.height
    const k = 1 - Math.exp(-ms / 1000 * 7)
    this.cam.x += (x - this.cam.x) * k
    this.cam.y += (y - 16 - this.cam.y) * k
    const halfW = w / 2 / zoom, halfH = h / 2 / zoom
    const cx = this.map.width <= halfW * 2 ? this.map.width / 2 : Math.max(halfW, Math.min(this.map.width - halfW, this.cam.x))
    const cy = this.map.height <= halfH * 2 ? this.map.height / 2 : Math.max(halfH, Math.min(this.map.height - halfH, this.cam.y))
    const res = this.app.renderer.resolution
    this.world.scale.set(zoom)
    this.world.position.set(Math.round((w / 2 - cx * zoom) * res) / res, Math.round((h / 2 - cy * zoom) * res) / res)
    if (this.lights.visible) {
      this.nightShade.width = w
      this.nightShade.height = h
      this.lights.scale.set(zoom)
      this.lights.position.copyFrom(this.world.position)
      this.playerLight.position.set(x, y - 14)
    }

    // cull sorted sprites to the viewport
    const vx0 = cx - halfW - 64, vx1 = cx + halfW + 64, vy0 = cy - halfH - 128, vy1 = cy + halfH + 64
    for (const s of this.cullables) s.visible = s.x < vx1 && s.x + s.width > vx0 && s.y < vy1 && s.y + s.height > vy0

    // destination marker
    if (this.markerT >= 0) {
      this.markerT += ms / 1000
      const life = this.markerKind === 'go' ? (this.path.length ? 99 : 1.4) : 1.2
      const t = this.markerT
      this.marker.clear()
      if (t > life) this.markerT = -1
      else {
        const fade = Math.min(1, (life - t) / 0.3)
        const { x: mx, y: my } = this.markerPos
        if (this.markerKind === 'go') {
          const pulse = (t % 1.1) / 1.1
          // pop in with a small overshoot (badge pop, entrance only)
          const pt = Math.min(1, t / 0.25)
          const pop = this.reduced ? 1 : 1 + Math.sin(pt * Math.PI) * 0.45 * (1 - pt * 0.5) - (1 - pt) * 0.6
          this.marker.ellipse(mx, my, 6 + pulse * 10, 3 + pulse * 5).stroke({ width: 2 / zoom + 0.5, color: 0x2f5bea, alpha: (1 - pulse) * fade })
          this.marker.ellipse(mx, my, 4 * pop, 2 * pop).fill({ color: 0x2f5bea, alpha: 0.9 * fade })
          // a short pin above the dot, so the goal reads at every zoom
          const bob = this.reduced ? 0 : Math.sin(t * 4) * 1.2
          this.marker.circle(mx, my - 10 * pop + bob, 2.6 * pop).fill({ color: 0x2f5bea, alpha: 0.95 * fade })
          this.marker.moveTo(mx, my - 8 * pop + bob).lineTo(mx, my - 1).stroke({ width: 1.2, color: 0x2f5bea, alpha: 0.7 * fade })
        } else {
          // small shake on the refusal (6 px segments), then still
          const shake = this.reduced || t > 0.32 ? 0 : Math.sin(t * 60) * 2 * (1 - t / 0.32)
          const s = 6
          const mx0 = mx
          { const mx = mx0 + shake
          this.marker.moveTo(mx - s, my - s).lineTo(mx + s, my + s).moveTo(mx + s, my - s).lineTo(mx - s, my + s).stroke({ width: 2.5, color: 0xc2413b, alpha: fade }) }
        }
      }
    }

    // debug overlay
    this.debugLayer.visible = ui.debug
    if (ui.debug) {
      const { halfWidth: hw, halfHeight: hh } = this.map.manifest.foot
      this.debugFoot.clear()
      for (let gx = 0; gx <= this.map.width; gx += 256) this.debugFoot.moveTo(gx, 0).lineTo(gx, this.map.height)
      for (let gy = 0; gy <= this.map.height; gy += 256) this.debugFoot.moveTo(0, gy).lineTo(this.map.width, gy)
      this.debugFoot.stroke({ width: 1 / zoom, color: 0x1f1d3d, alpha: 0.25 })
      this.debugFoot.rect(this.body.x - hw, this.body.y - hh, hw * 2, hh * 2).fill({ color: 0x00ffaa, alpha: 0.85 })
      this.debugFoot.rect(this.body.x - 16, this.body.y - 38, 32, 40).stroke({ width: 1 / zoom, color: 0xffffff, alpha: 0.9 })
      if (this.path.length) {
        this.debugFoot.moveTo(this.body.x, this.body.y)
        for (const [px, py] of this.path) this.debugFoot.lineTo(px, py)
        this.debugFoot.stroke({ width: 2 / zoom, color: 0x2f5bea, alpha: 0.9 })
      }
    }

    // name tag follows the head in screen space (DOM, no React)
    if (this.tagEl) {
      const sx = this.world.position.x + x * zoom
      const sy = this.world.position.y + (y - 40 + sitDrop) * zoom
      this.tagEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`
    }

    // coarse UI state at ~10 Hz
    const now = performance.now()
    if (now - this.lastUi > 100) {
      this.lastUi = now
      this.updateZone()
      if (!this.sitting && !this.path.length) {
        const seat = seatNear(this.map, this.body.x, this.body.y, undefined, this.isTaken)
        const cur = ui.seatPrompt
        if ((seat?.id ?? null) !== (cur?.id ?? null)) this.store.set({ seatPrompt: seat ? { id: seat.id, label: this.seatLabel(seat) } : null })
      }
      for (const f of this.listeners) f({ x, y, facing: this.body.facing })
      this.sendMove(now)
    }
    this.renderRemotes(ms, zoom)
  }

  /** tell the server where we are: on change at ~10 Hz, and a heartbeat every 2 s */
  private sendMove(now: number) {
    if (!this.net || this.sitting) return
    const b = this.body
    const moving = b.moving
    const changed = Math.abs(b.x - this.sent.x) > 0.5 || Math.abs(b.y - this.sent.y) > 0.5 || moving !== this.sent.moving || b.facing !== this.sent.facing
    if (!changed && now - this.sent.at < 2000) return
    this.sent = { x: b.x, y: b.y, moving, facing: b.facing, at: now }
    this.net.move({ x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, facing: b.facing, moving })
  }

  private renderRemotes(ms: number, zoom: number) {
    const k = 1 - Math.exp(-ms / 1000 * 12)
    for (const r of this.remotes.values()) {
      r.x += (r.tx - r.x) * k
      r.y += (r.ty - r.y) * k
      const moving = r.moving && !r.seat
      r.animT = moving ? r.animT + ms : 0
      const col = moving ? Math.floor(r.animT / FRAME_MS) % 4 : 0
      if (r.frames) r.sprite.texture = r.frames[FACING_ROW[r.facing]]![col]!
      const drop = r.seat ? 3 : 0
      r.sprite.position.set(Math.round(r.x), Math.round(r.y) + drop)
      r.sprite.zIndex = r.y
      const sx = this.world.position.x + r.x * zoom
      const sy = this.world.position.y + (r.y - 40 + drop) * zoom
      r.tag.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`
    }
    const mk = this.maker
    if (mk) {
      const dx = this.body.x - mk.x, dy = this.body.y - mk.y
      const near = Math.hypot(dx, dy) < MAKER.reach
      if (near !== mk.near) { mk.near = near; this.store.set({ makerNear: near }) }
      // he looks at you when you come close, and back at the campus otherwise
      const facing: Facing = !near ? 'down' : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down'
      if (mk.frames) mk.sprite.texture = mk.frames[FACING_ROW[facing]]![0]!
      const sx = this.world.position.x + mk.x * zoom
      const sy = this.world.position.y + (mk.y - 40) * zoom
      mk.tag.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`
    }
  }

  /** Dark theme: the campus at dusk. Eases over ~600 ms, or instantly (under the theme wipe, or reduced motion). */
  setNight(on: boolean, instant = false) {
    this.nightTarget = on ? 1 : 0
    if (instant || this.reduced || !this.world.parent) { this.night = this.nightTarget; this.applyNight() }
    if (this.app.renderer) this.app.renderer.background.color = on ? 0x2f4a34 : 0x8fc46f
  }

  private buildNight() {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')!
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    const glow = Texture.from(c)
    const light = (x: number, y: number, w: number, h: number, tint: number, alpha: number) => {
      const s = new Sprite(glow)
      s.anchor.set(0.5)
      s.position.set(x, y)
      s.width = w
      s.height = h
      s.tint = tint
      s.alpha = alpha
      s.blendMode = 'add'
      this.lights.addChild(s)
      return s
    }
    // rooms keep their lights on: an even, soft-edged wash rather than a spot
    const rc = document.createElement('canvas')
    rc.width = rc.height = 64
    const rg = rc.getContext('2d')!
    const img = rg.createImageData(64, 64)
    for (let py = 0; py < 64; py++) for (let px = 0; px < 64; px++) {
      const d = Math.min(px, py, 63 - px, 63 - py) / 10
      const a = d >= 1 ? 1 : d * d * (3 - 2 * d)
      const k = (py * 64 + px) * 4
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255
      img.data[k + 3] = Math.round(a * 255)
    }
    rg.putImageData(img, 0, 0)
    const wash = Texture.from(rc)
    for (const r of this.map.manifest.rooms) {
      const [rx, ry, rw, rh] = r.bounds
      const s = new Sprite(wash)
      s.position.set(rx - 8, ry - 8)
      s.width = rw + 16
      s.height = rh + 16
      s.tint = 0xffe2b0
      s.alpha = 0.42
      s.blendMode = 'add'
      this.lights.addChild(s)
    }
    // lanterns: a halo at the lamp head and a pool on the ground
    for (const [stem, x, y, sortY] of this.map.manifest.outdoors) {
      if (stem !== 'lantern') continue
      light(x + 12, sortY - 2, 110, 46, 0xffc970, 0.38)
      light(x + 12, y + 14, 76, 76, 0xffd98a, 0.55)
    }
    this.playerLight = light(0, 0, 120, 84, 0xfff1d6, 0.28)
    this.nightShade.tint = 0x3a3f85
    this.nightShade.blendMode = 'multiply'
    this.app.stage.addChild(this.nightShade, this.lights)
    this.night = this.nightTarget = this.opts.night ? 1 : 0
    this.applyNight()
  }

  private applyNight() {
    const on = this.night > 0.001
    this.nightShade.visible = this.lights.visible = on
    if (!on) return
    // shade lerps toward the dusk tint; lights fade in with it
    this.nightShade.alpha = this.night * 0.78
    this.lights.alpha = this.night
  }

  private drawFx(ms: number) {
    const g = this.fx
    g.clear()
    if (!this.puffs.length && !this.ripples.length) return
    const dt = ms / 1000
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!
      p.t += dt
      const k = p.t / 0.42
      if (k >= 1) { this.puffs.splice(i, 1); continue }
      const e = 1 - (1 - k) * (1 - k)
      g.circle(p.x + p.dx * e * 3, p.y - e * 3, 1.4 + e * 2.2).fill({ color: 0xcdbfa6, alpha: 0.55 * (1 - k) })
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i]!
      r.t += dt
      const k = r.t / 0.5
      if (k >= 1) { this.ripples.splice(i, 1); continue }
      const e = 1 - Math.pow(1 - k, 3)
      g.ellipse(r.x, r.y, 4 + e * 18, 2 + e * 9).stroke({ width: 1.5, color: r.color, alpha: 0.6 * (1 - k) })
    }
  }

  private buildCollisionSprite() {
    const { gw, gh, blocked } = this.map
    const c = document.createElement('canvas')
    c.width = gw
    c.height = gh
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(gw, gh)
    for (let k = 0; k < blocked.length; k++) {
      if (!blocked[k]) continue
      img.data[k * 4] = 226; img.data[k * 4 + 1] = 40; img.data[k * 4 + 2] = 70; img.data[k * 4 + 3] = 110
    }
    ctx.putImageData(img, 0, 0)
    const s = new Sprite(Texture.from(c))
    s.scale.set(this.map.cell)
    return s
  }

  /** Debug and tests: current state snapshot */
  snapshot() {
    return {
      x: this.body.x, y: this.body.y, facing: this.body.facing, moving: this.body.moving,
      sitting: this.sitting?.id ?? null, routing: this.path.length > 0,
      zone: this.lastZone, room: this.lastRoom, fits: footFits(this.map, this.body.x, this.body.y),
      zoom: this.store.get().zoom,
      corrections: this.corrections,
      peers: [...this.remotes.values()].map((r) => ({ id: r.id, name: r.name, x: r.tx, y: r.ty, seat: r.seat })),
      world: { x: this.world.position.x, y: this.world.position.y },
    }
  }
}
