import type { Music } from '@huddle/protocol'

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
      for await (const d of col.find({ campus })) out.set(d.room, d.music)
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
