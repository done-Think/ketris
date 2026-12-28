import { requireDashboardFeature } from '@server/auth/session/require-dashboard-feature'
import type { ReactNode } from 'react'

import { ScopedMessages } from '@/i18n/scoped-messages'
import { dashboardMessageNamespaces, trialExpiredMessageNamespaces } from '@/i18n/message-selection'

import { OverdueAccountDialog, TrialExpiredDialog, TrialLastDayDialog } from '@modules/dashboard'
import { AppShell } from '@shared/components/layout/AppShell'

export default async function CrmLayout({ children }: { children: ReactNode }) {
  await requireDashboardFeature('pipeline')
  return (
    <ScopedMessages
      namespaces={[...dashboardMessageNamespaces, 'crm', ...trialExpiredMessageNamespaces]}
    >
      <AppShell>
        <TrialExpiredDialog />
        <OverdueAccountDialog />
        <TrialLastDayDialog />
        {children}
      </AppShell>
    </ScopedMessages>
  )
}
