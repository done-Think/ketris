'use client'

import dynamic from 'next/dynamic'
import { Box, Stack } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { DashboardNotificationsButton, DashboardPageHeader } from '@shared/components/layout'
import { resolveAccessProfile } from '@shared/lib/auth/access-policy'

import { emptyDashboardMetrics } from '../config/dashboard-metrics'
import { useAgencyOnboarding, useDismissAgencyOnboarding } from '../hooks/use-agency-onboarding'
import { useAgencyOverview } from '../hooks/use-agency-overview'
import { useDashboardOverview } from '../hooks/use-dashboard-overview'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import type { DashboardRecentLead, DashboardUpcomingActivity } from '../types/dashboard-overview'
import { shouldShowAgencyOnboarding } from '../utils/agency-onboarding'
import { buildDashboardMetrics } from '../utils/build-dashboard-metrics'
import { formatDashboardDate } from '../utils/format-dashboard-date'
import { AccessExpiryAlert } from './AccessExpiryAlert'
import { ActivityDetailModal } from './ActivityDetailModal'
import { AgencyOnboardingChecklist } from './AgencyOnboardingChecklist'
import { AgencyOverviewKpiGrid } from './AgencyOverviewKpiGrid'
import { AgencyRecentActivityPanel } from './AgencyRecentActivityPanel'
import { AgencyTopBrokersPanel } from './AgencyTopBrokersPanel'
import { DashboardMetricGrid } from './DashboardMetricGrid'
import { LeadDetailsModal } from './LeadDetailsModal'
import { PlanUsageAlert } from './PlanUsageAlert'
import { RecentLeadsTable } from './RecentLeadsTable'
import { UpcomingActivitiesPanel } from './UpcomingActivitiesPanel'
import { styles } from '../styles/dashboard-overview-page.styles'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'

// DataGrid and chart panels load in their own chunk; the skeleton is their Suspense fallback.
const AgencyRevenuePerformancePanel = dynamic(
  () =>
    import('./AgencyRevenuePerformancePanel').then((panel) => panel.AgencyRevenuePerformancePanel),
  {
    loading: () => <PanelSkeleton height={320} />,
  },
)

export function DashboardOverviewPage() {
  const locale = useLocale()
  const t = useTranslations('dashboard.overview')
  const { data: session } = useSession()
  const isAgencyManager = session?.role === 'OWNER'
  const [selectedActivity, setSelectedActivity] = useState<DashboardUpcomingActivity | null>(null)
  const [selectedLead, setSelectedLead] = useState<DashboardRecentLead | null>(null)

  const overview = useDashboardOverview().data
  const agency = useAgencyOverview(isAgencyManager)
  const tenantPlan = useTenantPlan(isAgencyManager).data
  const isAgencyAccount =
    resolveAccessProfile(session?.role, session?.accountType) === 'AGENCY_MANAGER'
  const onboarding = useAgencyOnboarding(isAgencyAccount).data
  const dismissOnboarding = useDismissAgencyOnboarding()
  const metrics = buildDashboardMetrics({ metrics: overview?.metrics ?? emptyDashboardMetrics, t })

  const upcomingActivitiesPanel = (
    <UpcomingActivitiesPanel
      activities={overview?.upcomingActivities ?? []}
      onActivitySelect={setSelectedActivity}
    />
  )

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader
          title={t('title')}
          subtitle={formatDashboardDate(locale)}
          actions={
            <Box sx={styles.desktopOnly}>
              <DashboardNotificationsButton />
            </Box>
          }
        />

        <AccessExpiryAlert />
        {tenantPlan ? <PlanUsageAlert capacity={tenantPlan.capacity} /> : null}
        {onboarding && shouldShowAgencyOnboarding(onboarding) ? (
          <AgencyOnboardingChecklist
            onboarding={onboarding}
            dismissing={dismissOnboarding.isPending}
            onDismiss={() => dismissOnboarding.mutate()}
          />
        ) : null}

        {isAgencyManager ? (
          <>
            <AgencyOverviewKpiGrid kpis={agency.overview?.kpis ?? []} />
          </>
        ) : null}

        <DashboardMetricGrid metrics={metrics} />

        {isAgencyManager ? (
          <>
            <Box sx={styles.twoColumns}>
              <AgencyRevenuePerformancePanel revenuePoints={agency.overview?.revenuePoints ?? []} />
              <AgencyTopBrokersPanel topBrokers={agency.overview?.topBrokers ?? []} />
            </Box>
            <Box sx={styles.twoColumns}>
              <AgencyRecentActivityPanel activities={agency.overview?.activities ?? []} />
              {upcomingActivitiesPanel}
            </Box>
          </>
        ) : (
          upcomingActivitiesPanel
        )}

        <RecentLeadsTable leads={overview?.recentLeads ?? []} onLeadSelect={setSelectedLead} />
      </Stack>

      <ActivityDetailModal activity={selectedActivity} onClose={() => setSelectedActivity(null)} />
      <LeadDetailsModal lead={selectedLead} onClose={() => setSelectedLead(null)} />
    </Box>
  )
}
