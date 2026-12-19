import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { SignInForm } from '@/components/auth/SignIn'
import { accountConfig } from '@/lib/server/accounts'
import { currentAccount } from '@/lib/server/entry'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Sign in · Huddle', robots: { index: false } }

export default async function SignInPage() {
  if (await currentAccount().catch(() => null)) redirect('/campus')
  const cfg = accountConfig()
  return <SignInForm org={cfg?.org ?? process.env.NEXT_PUBLIC_HUDDLE_ORG_NAME ?? 'Huddle'} ready={!!cfg} />
}
