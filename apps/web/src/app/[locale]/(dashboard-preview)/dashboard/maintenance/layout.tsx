import { requireDashboardFeature } from '@server/auth/session/require-dashboard-feature'
import type { ReactNode } from 'react'
import { Box } from '@mui/material'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { getPathname } from '@/i18n/navigation'
import { ScopedMessages } from '@/i18n/scoped-messages'
import { dashboardMessageNamespaces, trialExpiredMessageNamespaces } from '@/i18n/message-selection'
import { privateMetadata } from '@/i18n/seo'

import { resolveLocale } from '@/i18n/routing'
import type { LocaleRouteParams } from '@/i18n/types/route.types'
import { getRequestSession } from '@server/auth/session/get-request-session'
import { isLocalDashboardPreview } from '@server/auth/session/local-dashboard-preview'
import { OverdueAccountDialog, TrialExpiredDialog, TrialLastDayDialog } from '@modules/dashboard'
import { AppShell } from '@shared/components/layout/AppShell'
import { AuthenticationUnavailable } from '@shared/components/layout/AuthenticationUnavailable'

export const metadata = privateMetadata

export default async function MaintenancePreviewLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<LocaleRouteParams>
}) {
  const [{ locale }, requestHeaders] = await Promise.all([params, headers()])
  const allowLocalDashboardPreview = isLocalDashboardPreview(requestHeaders.get('host'))

  if (!allowLocalDashboardPreview) {
    const session = await getRequestSession()
    if (session?.authUnavailable) return <AuthenticationUnavailable />

    if (!session || session.scope !== 'tenant') {
      redirect(getPathname({ href: '/login', locale: resolveLocale(locale) }))
    }

    await requireDashboardFeature('maintenance')
  }

  return (
    <ScopedMessages
      namespaces={[
        ...dashboardMessageNamespaces,
        'dashboard.maintenance',
        ...trialExpiredMessageNamespaces,
      ]}
    >
      <AppShell allowLocalDashboardPreview={allowLocalDashboardPreview}>
        <TrialExpiredDialog />
        <OverdueAccountDialog />
        <TrialLastDayDialog />
        <Box sx={{ minHeight: '100vh' }}>{children}</Box>
      </AppShell>
    </ScopedMessages>
  )
}
