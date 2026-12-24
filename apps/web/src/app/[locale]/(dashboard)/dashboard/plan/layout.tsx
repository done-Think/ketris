import { requireDashboardFeature } from '@server/auth/session/require-dashboard-feature'
import type { ReactNode } from 'react'

import { ScopedMessages } from '@/i18n/scoped-messages'
import { dashboardMessageNamespaces, trialExpiredMessageNamespaces } from '@/i18n/message-selection'
import { privateMetadata } from '@/i18n/seo'

export const metadata = privateMetadata

export default async function ScopedLayout({ children }: { children: ReactNode }) {
  await requireDashboardFeature('plan')
  return (
    <ScopedMessages namespaces={[...dashboardMessageNamespaces, ...trialExpiredMessageNamespaces]}>
      {children}
    </ScopedMessages>
  )
}
