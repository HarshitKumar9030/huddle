// pnpm --filter @huddle/data migrate  — apply indexes to MONGODB_URI (idempotent, never drops)
import { connect, migrate } from '../src/mongo/index.ts'

const uri = process.env.MONGODB_URI
if (!uri) { console.error('MONGODB_URI is not set. Copy .env.example to .env.local or export it.'); process.exit(1) }
const store = await connect(uri)
try {
  const r = await migrate(store.db)
  console.log(`indexes: ${r.created.length} created, ${r.existing.length} already present`)
  for (const c of r.created) console.log('  +', c)
} finally { await store.close() }
