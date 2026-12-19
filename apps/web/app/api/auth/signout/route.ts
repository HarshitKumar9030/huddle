import { cookies } from 'next/headers'
import { accountConfig, db, SESSION_COOKIE } from '@/lib/server/accounts'
import { NO_STORE, sameOrigin } from '@/lib/server/entry'

export const dynamic = 'force-dynamic'

/** End this browser's session. The world server notices on the next ticket refresh. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ reason: 'forbidden' }, { status: 403, headers: NO_STORE })
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  const cfg = accountConfig()
  if (cfg && token && token.length <= 100) await (await db(cfg)).r.revokeSession(token).catch(() => {})
  jar.delete(SESSION_COOKIE)
  return Response.json({ ok: true }, { headers: NO_STORE })
}
