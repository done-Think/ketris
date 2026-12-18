import type { ReactNode } from 'react'

import { TrialExpiredDialog } from '@modules/dashboard'
import { AppShell } from '@shared/components/layout/AppShell'

export default function DashboardSectionLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <TrialExpiredDialog />
      {children}
    </AppShell>
  )
}
