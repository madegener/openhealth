import type { NextConfig } from 'next'

const config: NextConfig = {
  output: process.env.OPENHEALTH_STANDALONE === '1' ? 'standalone' : undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: { root: process.cwd() },
  devIndicators: false,
  async headers() {
    return [{
      source: '/admin/:path*',
      headers: [
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'same-origin' },
      ],
    }]
  },
}

export default config
