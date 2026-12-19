'use client'
import { Room, RoomEvent, Track, type Participant, type RemoteTrack, type RemoteTrackPublication } from 'livekit-client'
import type { CallGrant } from '@huddle/protocol'

export interface Tile {
  id: string
  name: string
  local: boolean
  speaking: boolean
  mic: boolean
  camera: Track | null
  screen: Track | null
}

export interface CallView {
  status: 'idle' | 'connecting' | 'connected' | 'reconnecting'
  room: string | null
  /** hearing the room's meeting without being on it (no tiles, nothing published) */
  listening: boolean
  mic: boolean
  camera: boolean
  screen: boolean
  tiles: Tile[]
  error: string | null
}

const IDLE: CallView = { status: 'idle', room: null, listening: false, mic: false, camera: false, screen: false, tiles: [], error: null }

/**
 * One room call. Joins with microphone and camera OFF; each turns on only when the person
 * clicks it, which is also when the browser asks for permission. Remote audio plays through
 * hidden audio elements; video is attached by the tiles.
 */
export class CallController {
  private room: Room | null = null
  private view: CallView = IDLE
  private subs = new Set<() => void>()
  private audioHost: HTMLElement
  private volume = 1

  constructor() {
    this.audioHost = document.createElement('div')
    this.audioHost.hidden = true
    this.audioHost.dataset.testid = 'call-audio'
    document.body.appendChild(this.audioHost)
  }

  get state() { return this.view }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  private set(p: Partial<CallView>) { this.view = { ...this.view, ...p }; this.subs.forEach((f) => f()) }

  async join(grant: CallGrant) {
    await this.leave()
    const room = new Room({ adaptiveStream: true, dynacast: true })
    this.room = room
    this.set({ ...IDLE, status: 'connecting', room: grant.room, listening: grant.listen })
    const refresh = () => this.refresh()
    room
      .on(RoomEvent.ParticipantConnected, refresh)
      .on(RoomEvent.ParticipantDisconnected, refresh)
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio) { const el = track.attach(); el.volume = this.volume; this.audioHost.appendChild(el) }
        refresh()
      })
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, _pub: RemoteTrackPublication) => { track.detach().forEach((el) => el.remove()); refresh() })
      .on(RoomEvent.TrackMuted, refresh)
      .on(RoomEvent.TrackUnmuted, refresh)
      .on(RoomEvent.LocalTrackPublished, refresh)
      .on(RoomEvent.LocalTrackUnpublished, refresh)
      .on(RoomEvent.ActiveSpeakersChanged, refresh)
      .on(RoomEvent.Reconnecting, () => this.set({ status: 'reconnecting' }))
      .on(RoomEvent.Reconnected, () => { this.set({ status: 'connected' }); refresh() })
      .on(RoomEvent.Disconnected, () => { if (this.room === room) { this.cleanup(); this.set(IDLE) } })
    try {
      await room.connect(grant.url, grant.token, { autoSubscribe: true })
      if (this.room !== room) return
      this.set({ status: 'connected' })
      refresh()
    } catch {
      if (this.room === room) { this.cleanup(); this.set({ ...IDLE, error: 'Could not connect to the call. Check your connection and try again.' }) }
    }
  }

  async leave() {
    const room = this.room
    if (!room) return
    this.room = null
    this.cleanup()
    await room.disconnect().catch(() => { /* already gone */ })
    this.set(IDLE)
  }

  private cleanup() { this.audioHost.replaceChildren() }

  /** the sound toggle mutes meetings you overhear as well as calls */
  setVolume(v: number) {
    this.volume = v
    for (const el of this.audioHost.querySelectorAll('audio')) el.volume = v
  }

  /** turn a device on or off; only ever called from a click */
  async toggle(kind: 'mic' | 'camera' | 'screen') {
    const lp = this.room?.localParticipant
    if (!lp) return
    const next = !this.view[kind]
    try {
      if (kind === 'mic') await lp.setMicrophoneEnabled(next)
      else if (kind === 'camera') await lp.setCameraEnabled(next)
      else await lp.setScreenShareEnabled(next, { audio: false })
      this.set({ error: null })
    } catch (e) {
      const denied = e instanceof Error && /Permission|NotAllowed/i.test(e.name + e.message)
      const what = kind === 'mic' ? 'microphone' : kind === 'camera' ? 'camera' : 'screen sharing'
      this.set({ error: denied ? `Your browser blocked the ${what}. Allow it in the address bar, then try again.` : `Could not turn on the ${what}.` })
    }
    this.refresh()
  }

  private refresh() {
    const room = this.room
    if (!room) return
    const tile = (p: Participant, local: boolean): Tile => ({
      id: p.identity,
      name: p.name || p.identity,
      local,
      speaking: p.isSpeaking,
      mic: p.isMicrophoneEnabled,
      camera: p.getTrackPublication(Track.Source.Camera)?.isMuted === false ? p.getTrackPublication(Track.Source.Camera)?.track ?? null : null,
      screen: p.getTrackPublication(Track.Source.ScreenShare)?.track ?? null,
    })
    const lp = room.localParticipant
    if (this.view.listening) {
      this.set({ tiles: [...room.remoteParticipants.values()].map((p) => tile(p, false)) })
      return
    }
    this.set({
      mic: lp.isMicrophoneEnabled,
      camera: lp.isCameraEnabled,
      screen: lp.isScreenShareEnabled,
      tiles: [tile(lp, true), ...[...room.remoteParticipants.values()].map((p) => tile(p, false))],
    })
  }

  destroy() { void this.leave(); this.audioHost.remove() }
}
