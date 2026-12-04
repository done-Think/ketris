export const storedMediaSecurityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
} as const

export function storedMediaLengthHeader(contentLength: number | undefined): Record<string, string> {
  return contentLength === undefined ? {} : { 'Content-Length': String(contentLength) }
}
