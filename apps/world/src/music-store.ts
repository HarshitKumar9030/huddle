import type { Music, MusicItem } from '@huddle/protocol'

/** records saved before queues (0.3.0) held one link at the top level */
export function upgradeMusic(raw: unknown): Music | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<Music> & Partial<MusicItem>
  if (Array.isArray(r.items)) return { items: r.items, setBy: r.setBy ?? '', setAt: r.setAt ?? Date.now(), lists: r.lists ?? {}, lengths: r.lengths ?? {} }
  if (r.provider && r.kind && r.id) return { items: [{ provider: r.provider, kind: r.kind, id: r.id }], setBy: r.setBy ?? '', setAt: r.setAt ?? Date.now(), lists: {}, lengths: {} }
  return null
}

/** Where room music survives restarts. Memory in development without a database; MongoDB otherwise. */
export interface MusicStore {
  load(): Promise<Map<string, Music>>
  save(room: string, music: Music | null): Promise<void>
  close(): Promise<void>
}

export function memoryMusicStore(): MusicStore {
  const m = new Map<string, Music>()
  return {
    async load() { return new Map(m) },
    async save(room, music) { if (music) m.set(room, music); else m.delete(room) },
    async close() { /* nothing */ },
  }
}

/** one document per room, keyed by campus and room id; holds no personal data beyond the admin's id */
export async function mongoMusicStore(uri: string, campus: string): Promise<MusicStore> {
  const { connect } = await import('@huddle/data/mongo')
  const store = await connect(uri)
  const col = store.db.collection<{ _id: string; campus: string; room: string; music: Music }>('room_music')
  return {
    async load() {
      const out = new Map<string, Music>()
      for await (const d of col.find({ campus })) { const m = upgradeMusic(d.music); if (m) out.set(d.room, m) }
      return out
    },
    async save(room, music) {
      const _id = `${campus}:${room}`
      if (music) await col.updateOne({ _id }, { $set: { campus, room, music } }, { upsert: true })
      else await col.deleteOne({ _id })
    },
    close: () => store.close(),
  }
}
