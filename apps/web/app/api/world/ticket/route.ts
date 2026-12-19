import { currentGuest, ticketFor, worldUrl, NO_STORE } from '@/lib/server/entry'

export const dynamic = 'force-dynamic'

/**
 * A two-minute ticket for the world server. Identity and role are decided here, on the server.
 * Until credential sign-in lands, production answers 401 (fail closed).
 */
export async function GET() {
  const who = await currentGuest(true)
  if (!who) return Response.json({ reason: 'sign-in-required' }, { status: 401, headers: NO_STORE })
  return Response.json({ ticket: ticketFor(who), url: worldUrl(), identity: who }, { headers: NO_STORE })
}
