import { configFromEnv, startWorld } from './server.ts'

const cfg = configFromEnv()
if (cfg.production && !cfg.origin) throw new Error('WORLD_ALLOWED_ORIGIN must be set in production.')
const world = startWorld(cfg)
await world.listen(Number(process.env.WORLD_PORT ?? 3101))
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { void world.close().then(() => process.exit(0)) })
