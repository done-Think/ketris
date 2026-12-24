import type { ReactNode } from 'react'
import { Box } from '@mui/material'
import { redirect } from 'next/navigation'

import { getPathname } from '@/i18n/navigation'
import { ScopedMessages } from '@/i18n/scoped-messages'
import { dashboardMessageNamespaces, trialExpiredMessageNamespaces } from '@/i18n/message-selection'
import { privateMetadata } from '@/i18n/seo'

import { resolveLocale } from '@/i18n/routing'
import type { LocaleRouteParams } from '@/i18n/types/route.types'
import { getRequestSession } from '@server/auth/session/get-request-session'
import { AuthenticationUnavailable } from '@shared/components/layout/AuthenticationUnavailable'

export const metadata = privateMetadata

export default async function DashboardLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<LocaleRouteParams>
}) {
  const { locale } = await params
  const session = await getRequestSession()
  if (session?.authUnavailable) return <AuthenticationUnavailable />

  if (!session || session.scope !== 'tenant') {
    redirect(getPathname({ href: '/login', locale: resolveLocale(locale) }))
  }

  return (
    <ScopedMessages namespaces={[...dashboardMessageNamespaces, ...trialExpiredMessageNamespaces]}>
      <Box sx={{ minHeight: '100vh' }}>{children}</Box>
    </ScopedMessages>
  )
}
