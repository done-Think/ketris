'use client'

import dynamic from 'next/dynamic'
import { Box, Stack } from '@mui/material'
import { useLocale, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo, useState } from 'react'

import { useRouter } from '@/i18n/navigation'
import { DashboardPageHeader } from '@shared/components/layout'

import { useCurrentMonth } from '../hooks/use-current-month'
import { useCharges, useExportCharges, useFinancialSummary } from '../hooks/use-financial'
import { useFinancialError } from '../hooks/use-financial-error'
import { useFinancialFormat } from '../hooks/use-financial-format'
import { styles } from '../styles/financial-dashboard-page.styles'
import {
  mapChargeListItemToFinancialEntry,
  mapFinancialSummaryToKpis,
  mapMonthlySeriesToMovement,
  mapUpcomingChargesToDues,
} from '../utils/financial-summary-adapter'
import { recentMonths } from '../utils/month'
import { FinancialDashboardHeaderActions } from './FinancialDashboardHeaderActions'
import { FinancialKpiCards } from './FinancialKpiCards'
import { FinancialUpcomingDueList } from './FinancialUpcomingDueList'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'

// DataGrid and chart panels load in their own chunk; the skeleton is their Suspense fallback.
const FinancialEntriesTable = dynamic(
  () => import('./FinancialEntriesTable').then((panel) => panel.FinancialEntriesTable),
  {
    loading: () => <PanelSkeleton height={420} />,
  },
)
const FinancialMovementChart = dynamic(
  () => import('./FinancialMovementChart').then((panel) => panel.FinancialMovementChart),
  {
    loading: () => <PanelSkeleton height={300} />,
  },
)

export function FinancialDashboardPage() {
  const t = useTranslations('dashboard.finance')
  const locale = useLocale()
  const router = useRouter()
  const format = useFinancialFormat()
  const errorMessage = useFinancialError()
  const { enqueueSnackbar } = useSnackbar()
  const currentMonth = useCurrentMonth()
  const monthOptions = useMemo(() => recentMonths(currentMonth, 12), [currentMonth])
  const [month, setMonth] = useState(currentMonth)
  const summary = useFinancialSummary(month).data
  const entries = useCharges({ dueMonth: month, pageSize: 8 }).data?.items ?? []
  const exportCharges = useExportCharges()
  const openCharge = (id: string) =>
    router.push({ pathname: '/dashboard/finance/charges/[id]', params: { id } })

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          actions={
            <FinancialDashboardHeaderActions
              month={month}
              months={monthOptions}
              exporting={exportCharges.isPending}
              onMonthChange={setMonth}
              onExport={() =>
                exportCharges.mutate(
                  { month, locale },
                  {
                    onError: (error) =>
                      enqueueSnackbar(errorMessage(error, 'exportFailed'), { variant: 'error' }),
                  },
                )
              }
            />
          }
        />
        <FinancialKpiCards
          kpis={mapFinancialSummaryToKpis(summary, format.currency, format.percent)}
        />
        <Box sx={styles.grid}>
          <FinancialMovementChart
            movement={mapMonthlySeriesToMovement(summary?.monthlySeries ?? [], format.shortMonth)}
          />
          <FinancialUpcomingDueList
            items={mapUpcomingChargesToDues(summary?.upcomingDues ?? [])}
            onOpen={openCharge}
          />
        </Box>
        <FinancialEntriesTable
          entries={entries.map(mapChargeListItemToFinancialEntry)}
          onOpen={openCharge}
        />
      </Stack>
    </Box>
  )
}
