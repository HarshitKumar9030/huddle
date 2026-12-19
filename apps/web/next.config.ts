import type { NextConfig } from 'next'

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@huddle/world-core'],
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      {
        source: '/campus/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },
}
export default config
