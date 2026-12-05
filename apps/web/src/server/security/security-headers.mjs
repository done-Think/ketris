function origin(value, publicDsn = false) {
  if (!value) return undefined
  if (value.startsWith('/') && !value.startsWith('//')) return undefined
  const url = new URL(value)
  if (
    !/^https?:\/\/(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d+)?$/.test(url.origin) ||
    (!publicDsn && url.username) ||
    url.password
  )
    throw new Error('Security policy sources must be HTTP origins without credentials.')
  return url.origin
}

export function contentSecurityPolicy(nonce, environment = process.env) {
  const development = environment.NODE_ENV === 'development'
  const connections = new Set([
    "'self'",
    'https://basemaps.cartocdn.com',
    'https://*.basemaps.cartocdn.com',
    origin(environment.NEXT_PUBLIC_MAP_STYLE_URL),
    origin(environment.NEXT_PUBLIC_API_URL),
    origin(environment.NEXT_PUBLIC_SENTRY_DSN, true),
    ...(environment.CSP_CONNECT_ORIGINS ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((value) => origin(value)),
    ...(development ? ['ws:', 'wss:'] : []),
  ])
  connections.delete(undefined)
  if (nonce && !/^[A-Za-z0-9+/=_-]+$/.test(nonce)) throw new Error('Invalid CSP nonce.')
  return [
    "default-src 'self'",
    `script-src 'self'${nonce ? ` 'nonce-${nonce}'` : ''}${development ? " 'unsafe-eval'" : ''}`,
    "script-src-attr 'none'",
    `style-src 'self'${nonce ? ` 'nonce-${nonce}'` : ''}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com https://basemaps.cartocdn.com",
    `connect-src ${[...connections].join(' ')}`,
    "worker-src 'self' blob:",
    "media-src 'self' blob: https:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'report-uri /api/security/csp-report',
    'report-to csp',
  ].join('; ')
}

export function globalSecurityHeaders(environment = process.env) {
  return [
    { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
    {
      key: 'Content-Security-Policy-Report-Only',
      value: contentSecurityPolicy(undefined, environment),
    },
    { key: 'Reporting-Endpoints', value: 'csp="/api/security/csp-report"' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()',
    },
    ...(environment.NODE_ENV === 'production'
      ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]
      : []),
  ]
}
