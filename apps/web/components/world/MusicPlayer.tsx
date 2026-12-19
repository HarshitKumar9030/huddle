'use client'
import { useEffect, useRef } from 'react'
import { musicPosition, spotifyUri, type Music, type MusicMeta } from '@huddle/protocol'

/**
 * Room music that everyone hears at the same moment. The room's queue runs on a clock that
 * started when an admin chose it (Music.setAt), and keeps running while nobody listens: each
 * player reads the clock, plays that track at that offset, and checks itself every few seconds.
 * What a player learns (a playlist's videos, a video's length) goes back to the server so the
 * next listener can sync at once.
 */

const VOLUME = 35
/** re-seek when this far from the clock */
const DRIFT_S = 2.5
const CHECK_MS = 8000

// ---------------------------------------------------------------- YouTube IFrame API (only what we use)
interface YTPlayer {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void
  cuePlaylist(o: { list: string; listType: 'playlist' }): void
  getPlaylist(): string[] | null
  playVideo(): void
  pauseVideo(): void
  setVolume(v: number): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  getVideoData(): { video_id?: string; title?: string }
  destroy(): void
}
interface YTNamespace {
  Player: new (el: HTMLElement, o: {
    host: string; width: number; height: number
    playerVars: Record<string, number | string>
    events: { onReady?: () => void; onStateChange?: (e: { data: number }) => void; onError?: (e: { data: number }) => void }
  }) => YTPlayer
}
declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
    onSpotifyIframeApiReady?: (api: SpotifyAPI) => void
  }
}
const ENDED = 0, PLAYING = 1, BUFFERING = 3, CUED = 5
/** give a freshly loaded video this long to start before judging it */
const SETTLE_MS = 6000

let ytApi: Promise<YTNamespace> | null = null
function loadYouTube(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  ytApi ??= new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT!) }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    s.onerror = () => { ytApi = null; reject(new Error('youtube')) }
    document.head.append(s)
  })
  return ytApi
}

export interface PlayerProps {
  music: Music
  playing: boolean
  /** Spotify only: whether the embed is actually playing on this device */
  onActive?: (on: boolean) => void
  /** server clock minus this device's clock */
  offset: number
  onMeta: (m: Omit<MusicMeta, 'room'>) => void
  onTitle: (title: string | null) => void
}

function YouTubeRoomPlayer({ music, playing, offset, onMeta, onTitle }: PlayerProps) {
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const ready = useRef(false)
  // the newest props, for callbacks the player calls later
  const live = useRef({ music, playing, offset, onMeta, onTitle })
  live.current = { music, playing, offset, onMeta, onTitle }
  // what this player learned, used at once without waiting for the server's echo
  const learned = useRef({ lists: {} as Record<string, string[]>, lengths: {} as Record<string, number> })
  const pendingList = useRef<string | null>(null)
  const measuring = useRef<string | null>(null)
  const loadedAt = useRef({ video: '', at: 0 })
  /** live streams have no length: everyone is already at "now", so leave them playing */
  const live_ = useRef(new Set<string>())

  const sync = useRef(() => {})
  sync.current = () => {
    const p = player.current
    const { music: m, playing: on, offset: off } = live.current
    if (!p || !ready.current) return
    if (!on) { p.pauseVideo(); return }
    const merged = { ...m, lists: { ...learned.current.lists, ...m.lists }, lengths: { ...learned.current.lengths, ...m.lengths } }
    const pos = musicPosition(merged, Date.now() + off)
    if (pos.at === 'empty') { p.pauseVideo(); return }
    if (pos.at === 'need-list') {
      if (pendingList.current === pos.list) return
      pendingList.current = pos.list
      p.cuePlaylist({ list: pos.list, listType: 'playlist' })
      return
    }
    measuring.current = pos.at === 'need-length' ? pos.video : null
    const now = p.getVideoData()?.video_id
    const state = p.getPlayerState()
    if (now === pos.video) {
      // still starting: wait rather than reload
      if (state === BUFFERING || (loadedAt.current.video === pos.video && Date.now() - loadedAt.current.at < SETTLE_MS && state !== ENDED)) return
      if (state === PLAYING && (pos.at === 'need-length' || live_.current.has(pos.video) || Math.abs(p.getCurrentTime() - pos.offset) < DRIFT_S)) return
      if (state !== PLAYING && state !== ENDED) { p.playVideo(); return }
    }
    loadedAt.current = { video: pos.video, at: Date.now() }
    p.loadVideoById({ videoId: pos.video, startSeconds: live_.current.has(pos.video) ? 0 : Math.max(0, pos.offset) })
    p.setVolume(VOLUME)
  }

  useEffect(() => {
    let dead = false
    const el = document.createElement('div')
    host.current?.append(el)
    void loadYouTube().then((YT) => {
      if (dead) return
      player.current = new YT.Player(el, {
        host: 'https://www.youtube-nocookie.com',
        width: 2,
        height: 2,
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, playsinline: 1, rel: 0, fs: 0, iv_load_policy: 3 },
        events: {
          onReady: () => { ready.current = true; player.current?.setVolume(VOLUME); sync.current() },
          onStateChange: (e) => {
            const p = player.current
            if (!p) return
            if (e.data === CUED && pendingList.current) {
              const ids = p.getPlaylist()
              if (ids?.length) {
                const list = pendingList.current
                pendingList.current = null
                learned.current.lists[list] = ids.slice(0, 200)
                live.current.onMeta({ lists: { [list]: ids.slice(0, 200) } })
                sync.current()
              }
              return
            }
            if (e.data === PLAYING) {
              const d = p.getVideoData()
              live.current.onTitle(d?.title || null)
              const v = d?.video_id
              const len = p.getDuration()
              // a live stream reports no length (or a moving one) once it plays
              if (v && len < 1) live_.current.add(v)
              if (v && len >= 1 && !live_.current.has(v) && !live.current.music.lengths[v] && !learned.current.lengths[v]) {
                learned.current.lengths[v] = len
                live.current.onMeta({ lengths: { [v]: len } })
                // the clock may already be past this one: go where it says
                if (measuring.current === v) sync.current()
              }
              if (!live.current.playing) p.pauseVideo()
            }
            if (e.data === ENDED) sync.current()
          },
          // a video that can't be embedded or is gone: everyone hits the same wall, so skip it the same way
          onError: () => {
            const v = player.current?.getVideoData()?.video_id ?? measuring.current
            if (v) learned.current.lengths[v] = 1
            sync.current()
          },
        },
      })
    }).catch(() => live.current.onTitle(null))
    const t = setInterval(() => sync.current(), CHECK_MS)
    return () => { dead = true; clearInterval(t); player.current?.destroy(); player.current = null; ready.current = false; el.remove() }
  }, [])

  // a new queue, a meta update, play/pause or a better clock: check where we should be
  useEffect(() => { sync.current() }, [music, playing, offset])

  return <div ref={host} className="music-yt" aria-hidden="true" />
}

// ---------------------------------------------------------------- Spotify embed API
interface SpotifyController {
  addListener(ev: 'playback_update', f: (e: { data: { isPaused: boolean; position: number; duration: number } }) => void): void
  seek(seconds: number): void
  pause(): void
  resume(): void
  destroy(): void
}
interface SpotifyAPI { createController(el: HTMLElement, o: { uri: string; width: string; height: number }, cb: (c: SpotifyController) => void): void }
let spApi: Promise<SpotifyAPI> | null = null
function loadSpotify(): Promise<SpotifyAPI> {
  spApi ??= new Promise((resolve, reject) => {
    window.onSpotifyIframeApiReady = (api) => resolve(api)
    const s = document.createElement('script')
    s.src = 'https://open.spotify.com/embed/iframe-api/v1'
    s.async = true
    s.onerror = () => { spApi = null; reject(new Error('spotify')) }
    document.head.append(s)
  })
  return spApi
}

/**
 * Spotify embeds can't start themselves, so the person presses play. A single track or episode
 * then jumps to where the room's clock is; albums and playlists start from the top.
 */
function SpotifyRoomPlayer({ music, playing, offset, onActive }: PlayerProps) {
  const host = useRef<HTMLDivElement>(null)
  const ctl = useRef<SpotifyController | null>(null)
  const live = useRef({ music, playing, offset, onActive })
  live.current = { music, playing, offset, onActive }
  const item = music.items[0]!
  const single = item.kind === 'track' || item.kind === 'episode'

  useEffect(() => {
    let dead = false
    const el = document.createElement('div')
    host.current?.append(el)
    let synced = false
    void loadSpotify().then((api) => {
      if (dead) return
      api.createController(el, { uri: spotifyUri(item), width: '100%', height: 80 }, (c) => {
        if (dead) { c.destroy(); return }
        ctl.current = c
        c.addListener('playback_update', ({ data }) => {
          live.current.onActive?.(!data.isPaused)
          if (data.isPaused) { synced = false; return }
          if (!live.current.playing) { c.pause(); return }
          if (!single || synced || data.duration <= 0) return
          synced = true
          const want = (((Date.now() + live.current.offset - live.current.music.setAt) / 1000) % (data.duration / 1000))
          if (Math.abs(want - data.position / 1000) > DRIFT_S) c.seek(Math.floor(want))
        })
      })
    }).catch(() => {})
    return () => { dead = true; live.current.onActive?.(false); ctl.current?.destroy(); ctl.current = null; el.remove() }
  }, [item, single])

  useEffect(() => { if (!playing) ctl.current?.pause() }, [playing])

  return <div ref={host} className="music-spotify" hidden={!playing} />
}

export function RoomMusicPlayer(props: PlayerProps) {
  const sp = props.music.items[0]?.provider === 'spotify'
  // a new queue starts a new clock and a new player
  return sp ? <SpotifyRoomPlayer key={props.music.setAt} {...props} /> : <YouTubeRoomPlayer key={props.music.setAt} {...props} />
}
