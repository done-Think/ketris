'use client'

import HomeWorkOutlinedIcon from '@mui/icons-material/HomeWorkOutlined'
import { Box, Button, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'

import { DashboardPageHeader } from '@shared/components/layout'
import { EmptyStatePanel } from '@shared/components/ui/EmptyStatePanel'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'

import { useCurrentMonth } from '../hooks/use-current-month'
import { useOwnerStatement } from '../hooks/use-financial'
import { styles } from '../styles/owner-statement.styles'
import { recentMonths } from '../utils/month'
import { DashboardMonthSelector } from './DashboardMonthSelector'
import { OwnerStatementKpis } from './OwnerStatementKpis'
import { OwnerStatementPropertyCard } from './OwnerStatementPropertyCard'

export function OwnerStatementPage() {
  const t = useTranslations('charges.ownerStatement')
  const currentMonth = useCurrentMonth()
  const monthOptions = useMemo(() => recentMonths(currentMonth, 12), [currentMonth])
  const [month, setMonth] = useState(currentMonth)
  const statement = useOwnerStatement(month)

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          actions={
            <DashboardMonthSelector value={month} options={monthOptions} onChange={setMonth} />
          }
        />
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
