'use client'

import { Alert, Box, Stack, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { DashboardPageHeader } from '@shared/components/layout'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'
import { formatCurrency } from '@shared/lib/utils/format'

import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { styles } from '../styles/tenant-plan-page.styles'
import { buildTenantPlanFields } from '../utils/build-tenant-plan-fields'
import { PlanUsageAlert } from './PlanUsageAlert'

export function TenantPlanPage() {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const planQuery = useTenantPlan(true)
  const plan = planQuery.data
  const access = useTenantAccess(true).data
  const money = (value: number) => formatCurrency(value, format.number)

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader title={t('title')} subtitle={t('subtitle')} />
        {access?.trialExpired && access.trialEndsAt ? (
          <Alert severity="warning">
            {t('trialExpiredNotice', {
              date: format.dateTime(new Date(access.trialEndsAt), { dateStyle: 'short' }),
            })}
          </Alert>
        ) : null}
        {planQuery.isError ? <Alert severity="error">{t('loadError')}</Alert> : null}
        {planQuery.isPending ? <PanelSkeleton height={220} /> : null}
        {plan ? (
          <>
            {plan.billingExempt ? (
              <Alert severity="info">{t('billingExemptNotice')}</Alert>
            ) : (
              <PlanUsageAlert capacity={plan.capacity} />
            )}
            <DashboardPanel>
              <Box component="dl" sx={[styles.panelBody, styles.fields]}>
                {buildTenantPlanFields({ plan, t, money }).map(({ label, value }) => (
                  <Box key={label}>
                    <Typography component="dt" sx={styles.label}>
                      {label}
                    </Typography>
                    <Typography component="dd" sx={styles.value}>
                      {value}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </DashboardPanel>
          </>
        ) : null}
      </Stack>
    </Box>
  )
}
