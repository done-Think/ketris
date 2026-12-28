import type { ReactNode } from 'react'

import { OverdueAccountDialog, TrialExpiredDialog, TrialLastDayDialog } from '@modules/dashboard'
import { AppShell } from '@shared/components/layout/AppShell'

export default function DashboardSectionLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <TrialExpiredDialog />
      <OverdueAccountDialog />
      <TrialLastDayDialog />
      {children}
    </AppShell>
  )
}
