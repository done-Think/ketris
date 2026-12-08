import { readFileSync } from 'node:fs'
import { withSentryConfig } from '@sentry/nextjs'
import createNextIntlPlugin from 'next-intl/plugin'
import { globalSecurityHeaders } from './src/server/security/security-headers.mjs'

const configuredBuildWorkers = process.env.KETRIS_BUILD_WORKERS
  ? Number(process.env.KETRIS_BUILD_WORKERS)
  : undefined
if (
  configuredBuildWorkers !== undefined &&
  (!Number.isInteger(configuredBuildWorkers) || configuredBuildWorkers < 1)
) {
  throw new Error('KETRIS_BUILD_WORKERS deve ser um inteiro positivo.')
}

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compiler: {
    define: {
      __SENTRY_DEBUG__: process.env.NODE_ENV !== 'production',
    },
  },
  allowedDevOrigins: ['*.trycloudflare.com'],
  async headers() {
    return [
      { source: '/:path*', headers: globalSecurityHeaders() },
      ...[
        '/:locale/face_check/verify/:path*',
        '/:locale/dashboard/face_check/my-verifications/:path*',
      ].map((source) => ({
        source,
        headers: [
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=()' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        ],
      })),
    ]
  },
  async redirects() {
    return JSON.parse(
      readFileSync(new URL('./src/i18n/route-redirects.json', import.meta.url), 'utf8'),
    )
  },
  experimental: {
    ...(configuredBuildWorkers ? { cpus: configuredBuildWorkers } : {}),
    ...(process.env.KETRIS_BUILD_LOW_MEMORY === '1' ? { webpackMemoryOptimizations: true } : {}),
  },
  serverExternalPackages: ['swagger-ui-dist'],
  // The image optimizer is not used (no remote or next/image sources); disabling it removes the
  // /_next/image endpoint and its advisories (DTK-260).
  images: {
    unoptimized: true,
    remotePatterns: [],
  },
  transpilePackages: ['@mui/x-charts', '@mui/x-data-grid'],
  turbopack: {
    rules: {
      '*.mp4': { type: 'asset' },
      '*.webm': { type: 'asset' },
    },
  },
  webpack(config, { dev }) {
    if (dev && config.cache && typeof config.cache === 'object') {
      config.cache.version = `${config.cache.version ?? ''}:rsc-non-negative-timings-v1`
    }

    config.infrastructureLogging = {
      ...(config.infrastructureLogging ?? {}),
      level: 'error',
    }

    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      {
        module: /next-intl[/\\]dist[/\\]esm[/\\]production[/\\]extractor[/\\]format[/\\]index\.js/,
        message: /Critical dependency|Parsing of .* for build dependencies failed/,
      },
    ]

    config.module.rules.push({
      test: /\.(mp4|webm)$/i,
      type: 'asset/resource',
      generator: {
        filename: 'static/media/[name].[hash][ext]',
      },
    })

    return config
  },
}

export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: true,

  sourcemaps: {
    disable: process.env.KETRIS_BUILD_LOW_MEMORY === '1' && !process.env.SENTRY_AUTH_TOKEN,
    deleteSourcemapsAfterUpload: true,
  },

  silent: !process.env.CI,
  // org e project vem das variaveis de ambiente do Sentry
})
