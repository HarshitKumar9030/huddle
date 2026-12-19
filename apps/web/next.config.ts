import type { NextConfig } from 'next'

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@huddle/world-core', '@huddle/protocol', '@huddle/auth', '@huddle/data', '@huddle/mail'],
  // native and Node-only server packages stay out of the bundle
  serverExternalPackages: ['mongodb', '@node-rs/argon2', 'nodemailer'],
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
