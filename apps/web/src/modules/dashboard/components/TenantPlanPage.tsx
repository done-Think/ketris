'use client'

import { Alert, Box, Stack, Typography } from '@mui/material'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { DashboardPageHeader } from '@shared/components/layout'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'

import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { useTenantAccessPlan, useTenantPlanOptions } from '../hooks/use-tenant-access-plan'
import { styles } from '../styles/tenant-plan-page.styles'
import { returnPropertyIdFrom } from '../utils/return-property-id'
import { AccessPaymentDialog } from './AccessPaymentDialog'
import { PlanUsageAlert } from './PlanUsageAlert'
import { TenantPlanOptions } from './TenantPlanOptions'
import { TenantPlanOverview } from './TenantPlanOverview'

export function TenantPlanPage() {
  const t = useTranslations('dashboard.plan')
  const planQuery = useTenantPlan(true)
  const accessQuery = useTenantAccess(true)
  const optionsQuery = useTenantPlanOptions()
  const subscriptionQuery = useTenantAccessPlan(true)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const plan = planQuery.data
  const subscription = subscriptionQuery.data
  const returnPropertyId = returnPropertyIdFrom(useSearchParams().get('property'))
  const isLoading = planQuery.isPending || accessQuery.isPending || subscriptionQuery.isPending

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader title={t('title')} subtitle={t('subtitle')} />
        {planQuery.isError || subscriptionQuery.isError ? (
          <Alert severity="error">{t('loadError')}</Alert>
        ) : null}
        {plan && !plan.billingExempt ? <PlanUsageAlert capacity={plan.capacity} /> : null}
        {isLoading ? <PanelSkeleton height={320} /> : null}
        {!isLoading && plan && subscription ? (
          <TenantPlanOverview
            plan={plan}
            subscription={subscription}
            access={accessQuery.data}
            returnPropertyId={returnPropertyId}
            onPay={() => setPaymentOpen(true)}
          />
        ) : null}
        <Typography variant="h6" component="h2">
          {t('options.title')}
        </Typography>
        {optionsQuery.isError ? <Alert severity="error">{t('options.loadError')}</Alert> : null}
        {optionsQuery.data ? <TenantPlanOptions plans={optionsQuery.data} /> : null}
      </Stack>
      <AccessPaymentDialog open={paymentOpen} onClose={() => setPaymentOpen(false)} />
    </Box>
  )
}
