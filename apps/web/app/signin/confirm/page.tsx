import type { Metadata } from 'next'
import { ConfirmSignIn } from '@/components/auth/SignIn'
import { accountConfig } from '@/lib/server/accounts'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Sign in · Huddle', robots: { index: false }, referrer: 'no-referrer' }

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return <ConfirmSignIn token={typeof token === 'string' ? token : null} org={accountConfig()?.org ?? process.env.NEXT_PUBLIC_HUDDLE_ORG_NAME ?? 'Huddle'} />
}
