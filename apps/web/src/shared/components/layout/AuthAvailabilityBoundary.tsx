'use client'

import { useSession } from 'next-auth/react'
import { useInertContent } from '@shared/hooks/use-inert-content'
import { usePathname } from '@/i18n/navigation'

import type { AuthAvailabilityBoundaryProps } from '@shared/types/auth-availability'
import { AuthenticationUnavailable } from './AuthenticationUnavailable'
import { AuthAvailabilityContent, AuthUnavailableDialog } from './auth-availability.styles'

// Public marketplace pages work without a session: when the session check is down they keep
// rendering, and a failed data request surfaces as its own error instead of a blocking dialog.
const publicPrefixes = ['/properties', '/brokers', '/agencies', '/p', '/privacy']

export function isPublicMarketplacePath(pathname: string | null): boolean {
  if (!pathname) return false
  return (
    pathname === '/' ||
    publicPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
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
