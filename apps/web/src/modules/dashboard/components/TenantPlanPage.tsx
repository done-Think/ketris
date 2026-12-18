'use client'

import { Alert, Box, Stack, Typography } from '@mui/material'
import { useSearchParams } from 'next/navigation'
import { useFormatter, useTranslations } from 'next-intl'

import { DashboardPageHeader } from '@shared/components/layout'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'
import { formatCurrency } from '@shared/lib/utils/format'

import { useTenantPlan } from '../hooks/use-tenant-plan'
import {
  useStartTenantSubscription,
  useTenantPlanOptions,
  useTenantSubscription,
} from '../hooks/use-tenant-subscription'
import { styles } from '../styles/tenant-plan-page.styles'
import { buildTenantPlanFields } from '../utils/build-tenant-plan-fields'
import { returnPropertyIdFrom } from '../utils/return-property-id'
import { PlanUsageAlert } from './PlanUsageAlert'
import { SubscriptionPaymentPanel } from './SubscriptionPaymentPanel'
import { SubscriptionStartError } from './SubscriptionStartError'
import { TenantPlanOptions } from './TenantPlanOptions'
import { TenantSubscriptionStatus } from './TenantSubscriptionStatus'

export function TenantPlanPage() {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const planQuery = useTenantPlan(true)
  const plan = planQuery.data
  const money = (value: number) => formatCurrency(value, format.number)
  const optionsQuery = useTenantPlanOptions()
  const subscriptionQuery = useTenantSubscription()
  const startSubscription = useStartTenantSubscription()
  const subscription = subscriptionQuery.data
  const returnPropertyId = returnPropertyIdFrom(useSearchParams().get('property'))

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
        {subscription ? (
          <TenantSubscriptionStatus
            subscription={subscription}
            returnPropertyId={returnPropertyId}
          />
        ) : null}
        {startSubscription.isError ? (
          <SubscriptionStartError error={startSubscription.error} />
        ) : null}
        {startSubscription.data && !subscription?.active ? (
          <SubscriptionPaymentPanel
            paymentMethod={startSubscription.variables}
            started={startSubscription.data}
          />
        ) : null}
        <Typography variant="h6" component="h2">
          {t('options.title')}
        </Typography>
        {optionsQuery.isError || subscriptionQuery.isError ? (
          <Alert severity="error">{t('options.loadError')}</Alert>
        ) : null}
        {optionsQuery.data && subscription ? (
          <TenantPlanOptions
            plans={optionsQuery.data}
            subscription={subscription}
            isSubscribing={startSubscription.isPending}
            onSubscribe={(paymentMethod) => startSubscription.mutate(paymentMethod)}
          />
        ) : null}
      </Stack>
    </Box>
  )
}
