'use client'

import { Alert, Box, Stack, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { DashboardPageHeader } from '@shared/components/layout'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'
import { formatCurrency } from '@shared/lib/utils/format'

import { useTenantPlan } from '../hooks/use-tenant-plan'
import { styles } from '../styles/tenant-plan-page.styles'
import { PlanUsageAlert } from './PlanUsageAlert'

export function TenantPlanPage() {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const planQuery = useTenantPlan(true)
  const plan = planQuery.data
  const money = (value: number) => formatCurrency(value, format.number)

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader title={t('title')} subtitle={t('subtitle')} />
        {planQuery.isError ? <Alert severity="error">{t('loadError')}</Alert> : null}
        {planQuery.isPending ? <PanelSkeleton height={220} /> : null}
        {plan ? (
          <>
            <PlanUsageAlert capacity={plan.capacity} />
            <DashboardPanel>
              <Box component="dl" sx={[styles.panelBody, styles.fields]}>
                {[
                  {
                    label: t('fields.accountType'),
                    value: t('accountTypeValue', { accountType: plan.accountType }),
                  },
                  { label: t('fields.monthlyPrice'), value: money(plan.monthlyPrice) },
                  {
                    label: t('fields.usage'),
                    value: t('usageValue', {
                      unit: plan.capacity.usageUnit,
                      used: plan.capacity.used,
                      included: plan.capacity.includedUnits,
                    }),
                  },
                  {
                    label: t('fields.extraUnitPrice'),
                    value: plan.capacity.blocksOverage
                      ? t('noOverage')
                      : t('extraUnitPriceValue', {
                          unit: plan.capacity.usageUnit,
                          price: money(plan.extraUnitPrice),
                        }),
                  },
                  {
                    label: t('fields.estimatedCharge'),
                    value: money(plan.monthlyCharge?.total ?? plan.monthlyPrice),
                  },
                ].map(({ label, value }) => (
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
