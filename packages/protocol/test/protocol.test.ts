import { describe, expect, it } from 'vitest'
import { Hello, Move } from '../src/index.ts'
import { signTicket, verifyTicket, ticketSecretFromEnv, DEV_TICKET_SECRET } from '../src/ticket.ts'

const SECRET = 'x'.repeat(40)
const claims = { sub: 'u1', name: 'Curious Otter', avatar: 3, kind: 'dev' as const }

describe('tickets', () => {
  it('round trips and expires', () => {
    const t = signTicket(claims, SECRET, 1_000_000)
    expect(verifyTicket(t, SECRET, 1_000_000)).toMatchObject(claims)
    expect(verifyTicket(t, SECRET, 1_000_000 + 121_000)).toBeNull()
  })
  it('rejects tampering and the wrong secret', () => {
    const t = signTicket(claims, SECRET)
    const [p, m] = t.split('.')
    const forged = Buffer.from(Buffer.from(p!, 'base64url').toString().replace('u1', 'admin')).toString('base64url')
    expect(verifyTicket(`${forged}.${m}`, SECRET)).toBeNull()
    expect(verifyTicket(t, 'y'.repeat(40))).toBeNull()
    expect(verifyTicket('garbage', SECRET)).toBeNull()
  })
  it('production requires a real secret', () => {
    expect(() => ticketSecretFromEnv({ NODE_ENV: 'production' })).toThrow(/must be set/)
    expect(() => ticketSecretFromEnv({ NODE_ENV: 'production', WORLD_TICKET_SECRET: 'short' })).toThrow(/at least/)
    expect(ticketSecretFromEnv({ NODE_ENV: 'development' })).toBe(DEV_TICKET_SECRET)
  })
})

describe('messages', () => {
  it('validates hello and move', () => {
    expect(Hello.safeParse({ protocol: 1, map: 'zenith-3.1', spawnSeat: null }).success).toBe(true)
    expect(Hello.safeParse({ protocol: 2, map: 'zenith-3.1', spawnSeat: null }).success).toBe(false)
    expect(Move.safeParse({ seq: 1, x: 10, y: 10, facing: 'up', moving: true }).success).toBe(true)
    expect(Move.safeParse({ seq: 1, x: NaN, y: 10, facing: 'up', moving: true }).success).toBe(false)
    expect(Move.safeParse({ seq: 1, x: 1, y: 1, facing: 'sideways', moving: true }).success).toBe(false)
  })
})

import { parseMusicUrl, musicEmbedUrl } from '../src/index.ts'

describe('room music links', () => {
  it('keeps only provider, kind and id from YouTube and Spotify links', () => {
    expect(parseMusicUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toEqual({ provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ' })
    expect(parseMusicUrl('https://youtu.be/dQw4w9WgXcQ')).toEqual({ provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ' })
    expect(parseMusicUrl('https://music.youtube.com/playlist?list=PLabcdefghijkl')).toEqual({ provider: 'youtube', kind: 'playlist', id: 'PLabcdefghijkl' })
    expect(parseMusicUrl('https://open.spotify.com/intl-de/playlist/37i9dQZF1DXcBWIGoYBM5M?si=x')).toEqual({ provider: 'spotify', kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' })
  })
  it('refuses other hosts, plain http and malformed ids', () => {
    for (const bad of ['http://youtu.be/dQw4w9WgXcQ', 'https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com/watch?v=<script>', 'https://open.spotify.com/user/abc', 'javascript:alert(1)', 'not a url'])
      expect(parseMusicUrl(bad)).toBeNull()
  })
  it('builds embeds only on known hosts', () => {
    expect(musicEmbedUrl({ provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ' })).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/)
    expect(musicEmbedUrl({ provider: 'spotify', kind: 'album', id: '37i9dQZF1DXcBWIGoYBM5M' })).toBe('https://open.spotify.com/embed/album/37i9dQZF1DXcBWIGoYBM5M?theme=0')
  })
})

import { musicPosition, MusicMeta } from '../src/index.ts'
describe('room music clock', () => {
  const yt = (id: string, kind: 'video' | 'playlist' = 'video') => ({ provider: 'youtube' as const, kind, id })
  const A = 'aaaaaaaaaaa', B = 'bbbbbbbbbbb', C = 'ccccccccccc', L = 'PLxxxxxxxxxxxx'
  const base = { setAt: 0, lists: {} as Record<string, string[]>, lengths: {} as Record<string, number> }
  it('keeps running with nobody listening and wraps round the queue', () => {
    const m = { ...base, items: [yt(A), yt(B)], lengths: { [A]: 100, [B]: 50 } }
    expect(musicPosition(m, 30_000)).toEqual({ at: 'play', video: A, index: 0, offset: 30 })
    expect(musicPosition(m, 120_000)).toEqual({ at: 'play', video: B, index: 1, offset: 20 })
    // two and a half hours later it is still exact
    expect(musicPosition(m, (150 * 60 + 110) * 1000)).toEqual({ at: 'play', video: B, index: 1, offset: 10 })
  })
  it('asks the player for what it does not know yet', () => {
    expect(musicPosition({ ...base, items: [yt(L, 'playlist')] }, 5000)).toEqual({ at: 'need-list', list: L })
    const m = { ...base, items: [yt(L, 'playlist'), yt(C)], lists: { [L]: [A, B] }, lengths: { [A]: 10 } }
    expect(musicPosition(m, 25_000)).toEqual({ at: 'need-length', video: B, index: 1, offset: 15 })
    expect(musicPosition(m, 4_000)).toEqual({ at: 'play', video: A, index: 0, offset: 4 })
  })
  it('refuses odd metadata', () => {
    expect(MusicMeta.safeParse({ room: 'r', lengths: { [A]: 0 } }).success).toBe(false)
    expect(MusicMeta.safeParse({ room: 'r', lengths: { 'not an id': 5 } }).success).toBe(false)
    expect(MusicMeta.safeParse({ room: 'r', lists: { [L]: [A, B] }, lengths: { [A]: 212.4 } }).success).toBe(true)
  })
})
