import type { Metadata, Viewport } from 'next'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import './globals.css'
import { SoundLayer } from '@/components/SoundLayer'
import { THEME_BOOT } from '@/lib/theme'
import { site } from '@/lib/site'

export const metadata: Metadata = {
  title: `${site.product} · ${site.org}`,
  description: `Walk into a conversation. A virtual campus for ${site.org}.`,
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f7f3ec' }, { media: '(prefers-color-scheme: dark)', color: '#17162a' }] }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>
        <SoundLayer />
        {children}
      </body>
    </html>
  )
}
