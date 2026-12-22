'use client'

import HomeWorkOutlinedIcon from '@mui/icons-material/HomeWorkOutlined'
import { Box, Button, Stack, Typography } from '@mui/material'
import { useLocale, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo, useState } from 'react'

import { DashboardPageHeader } from '@shared/components/layout'
import { EmptyStatePanel } from '@shared/components/ui/EmptyStatePanel'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'

import { useCurrentMonth } from '../hooks/use-current-month'
import {
  useDownloadOwnerIncomeReport,
  useExportOwnerStatement,
  useOwnerStatement,
} from '../hooks/use-financial'
import { useFinancialError } from '../hooks/use-financial-error'
import { styles } from '../styles/owner-statement.styles'
import type { OwnerStatementExportFormat, OwnerStatementPageProps } from '../types/owner-statement'
import { recentMonths, recentYears } from '../utils/month'
import { OwnerStatementHeaderActions } from './OwnerStatementHeaderActions'
import { OwnerStatementKpis } from './OwnerStatementKpis'
import { OwnerStatementPropertyCard } from './OwnerStatementPropertyCard'

export function OwnerStatementPage({ notice }: OwnerStatementPageProps) {
  const t = useTranslations('charges.ownerStatement')
  const currentMonth = useCurrentMonth()
  const monthOptions = useMemo(() => recentMonths(currentMonth, 12), [currentMonth])
  const yearOptions = useMemo(() => recentYears(currentMonth, 3), [currentMonth])
  const [month, setMonth] = useState(currentMonth)
  const statement = useOwnerStatement(month)
  const locale = useLocale()
  const exportStatement = useExportOwnerStatement()
  const downloadReport = useDownloadOwnerIncomeReport()
  const errorMessage = useFinancialError()
  const { enqueueSnackbar } = useSnackbar()

  const exportAs = (format: OwnerStatementExportFormat) =>
    exportStatement.mutate(
      { month, locale, format },
      {
        onError: (error) =>
          enqueueSnackbar(errorMessage(error, 'statementExportFailed'), { variant: 'error' }),
      },
    )

  const downloadReportOf = (year: number) =>
    downloadReport.mutate(
      { year, locale },
      {
        onError: (error) =>
          enqueueSnackbar(errorMessage(error, 'incomeReportFailed'), { variant: 'error' }),
      },
    )

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          actions={
            <OwnerStatementHeaderActions
              month={month}
              months={monthOptions}
              years={yearOptions}
              exportingFormat={exportStatement.isPending ? exportStatement.variables.format : null}
              onMonthChange={setMonth}
              downloadingReport={downloadReport.isPending}
              onExport={exportAs}
              onDownloadReport={downloadReportOf}
            />
          }
        />
        {notice}
        {statement.isError && !statement.data ? (
          <Box role="alert" sx={styles.error}>
            <Typography>{t('loadFailed')}</Typography>
            <Button variant="outlined" onClick={() => void statement.refetch()}>
              {t('retry')}
            </Button>
          </Box>
        ) : !statement.data ? (
          <PanelSkeleton height={320} />
        ) : (
          <>
            <OwnerStatementKpis totals={statement.data.totals} />
            {statement.data.properties.length === 0 ? (
              <EmptyStatePanel
                icon={<HomeWorkOutlinedIcon />}
                title={t('emptyTitle')}
                description={t('emptyDescription')}
              />
            ) : (
              <Box sx={styles.list}>
                {statement.data.properties.map((property) => (
                  <OwnerStatementPropertyCard key={property.propertyId} property={property} />
                ))}
              </Box>
            )}
          </>
        )}
      </Stack>
    </Box>
  )
}
