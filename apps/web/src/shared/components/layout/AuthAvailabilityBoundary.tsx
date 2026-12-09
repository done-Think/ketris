'use client'

import { useSession } from 'next-auth/react'
import { useInertContent } from '@shared/hooks/use-inert-content'
import { usePathname } from 'next/navigation'
import { routing } from '@/i18n/routing'

import type { AuthAvailabilityBoundaryProps } from '@shared/types/auth-availability'
import { AuthenticationUnavailable } from './AuthenticationUnavailable'
import { AuthAvailabilityContent, AuthUnavailableDialog } from './auth-availability.styles'

// Public marketplace pages work without a session: when the session check is down they keep
// rendering, and a failed data request surfaces as its own error instead of a blocking dialog.
// The boundary sits above the intl provider, so it reads the raw URL and strips the locale prefix.
const publicRoutes = ['/properties', '/brokers', '/agencies', '/privacy', '/p/[handle]'] as const

const localePrefixes: readonly string[] = Object.values(
  (routing.localePrefix as { prefixes?: Record<string, string> }).prefixes ?? {},
)

function externalPrefixes(): string[] {
  const prefixes: string[] = []
  for (const route of publicRoutes) {
    const definition = routing.pathnames[route]
    const values = typeof definition === 'string' ? [definition] : Object.values(definition)
    for (const value of values) prefixes.push(value.split('[')[0].replace(/\/$/, ''))
  }
  return prefixes
}

const publicPrefixes = externalPrefixes()

export function isPublicMarketplacePath(pathname: string | null): boolean {
  if (!pathname) return false
  const locale = localePrefixes.find(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
  const path = locale ? pathname.slice(locale.length) || '/' : pathname
  if (path === '/') return true
  return publicPrefixes.some(
    (prefix) =>
      path === prefix ||
      path.startsWith(`${prefix}/`) ||
      (prefix.endsWith('@') && path.startsWith(prefix)),
  )
}

export function AuthAvailabilityBoundary({ children }: AuthAvailabilityBoundaryProps) {
  const { data: session } = useSession()
  const pathname = usePathname()
  const unavailable = session?.authUnavailable === true && !isPublicMarketplacePath(pathname)
  const inertRef = useInertContent(unavailable)

  return (
    <>
      <AuthAvailabilityContent aria-hidden={unavailable || undefined} ref={inertRef}>
        {children}
      </AuthAvailabilityContent>
      <AuthUnavailableDialog open={unavailable} disableEscapeKeyDown>
        <AuthenticationUnavailable />
      </AuthUnavailableDialog>
    </>
  )
}
