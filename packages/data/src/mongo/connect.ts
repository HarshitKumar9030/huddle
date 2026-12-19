import { MongoClient, type Db } from 'mongodb'
import { INDEXES } from '../indexes.ts'

export interface Store { client: MongoClient; db: Db; close(): Promise<void> }

/** Connect with sane timeouts. Transactions need a replica set (compose runs rs0). */
export async function connect(uri: string, dbName?: string): Promise<Store> {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, retryWrites: true, appName: 'huddle' })
  await client.connect()
  const db = client.db(dbName)
  return { client, db, close: () => client.close() }
}

export interface MigrateResult { created: string[]; existing: string[] }

/**
 * Apply every index in INDEXES. Idempotent: an index that exists with the same name is left alone.
 * Never drops anything; a changed spec under an existing name fails loudly so a human decides.
 */
export async function migrate(db: Db): Promise<MigrateResult> {
  const created: string[] = [], existing: string[] = []
  const have = new Map<string, Set<string>>()
  for (const spec of INDEXES) {
    if (!have.has(spec.collection)) {
      const names = await db.collection(spec.collection).listIndexes().toArray().catch(() => [] as { name: string }[])
      have.set(spec.collection, new Set(names.map((n) => n.name)))
    }
    const label = `${spec.collection}.${spec.name}`
    if (have.get(spec.collection)!.has(spec.name)) { existing.push(label); continue }
    await db.collection(spec.collection).createIndex(spec.key, {
      name: spec.name,
      ...(spec.unique ? { unique: true } : {}),
      ...(spec.expireAfterSeconds !== undefined ? { expireAfterSeconds: spec.expireAfterSeconds } : {}),
      ...(spec.partialFilterExpression ? { partialFilterExpression: spec.partialFilterExpression } : {}),
    })
    created.push(label)
  }
  return { created, existing }
}
