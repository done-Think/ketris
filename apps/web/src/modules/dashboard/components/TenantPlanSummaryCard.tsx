'use client'

import { Box, Button, Chip, Stack, Typography } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'

import { Link } from '@/i18n/navigation'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { canAccessFeature, resolveAccessProfile } from '@shared/lib/auth/access-policy'

import { tenantPlanStateColors } from '../config/tenant-plan-state'
import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantAccessPlan } from '../hooks/use-tenant-access-plan'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { styles } from '../styles/tenant-plan-summary-card.styles'
import { formatCalendarDay, planReferenceDay } from '../utils/calendar-day'
import { chargedPlanPrice } from '../utils/charged-plan-price'
import { needsPlanPayment, overdueReason, tenantPlanState } from '../utils/tenant-plan-state'
import { AccessPaymentDialog } from './AccessPaymentDialog'
import { PendingChargeNotice } from './PendingChargeNotice'
import { TenantPlanHero } from './TenantPlanHero'
import { TrialExpiredPlanSummary } from './TrialExpiredPlanSummary'

export function TenantPlanSummaryCard() {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const { data: session } = useSession()
  const visible = canAccessFeature(
    resolveAccessProfile(session?.role, session?.accountType),
    'plan',
  )
  const plan = useTenantPlan(visible).data
  const subscription = useTenantAccessPlan(visible).data
  const accessQuery = useTenantAccess(visible)
  const [activationOpen, setActivationOpen] = useState(false)

  if (!visible || !plan || !subscription || accessQuery.isPending) return null
  const state = tenantPlanState({
    billingExempt: plan.billingExempt,
    subscription,
    access: accessQuery.data,
  })
  const needsPayment = needsPlanPayment(state)
  const day = planReferenceDay(subscription, accessQuery.data)
  const reason = overdueReason({ accessUntil: subscription.accessUntil, access: accessQuery.data })
  const statusKey = state === 'OVERDUE' && reason === 'MANUAL' ? 'OVERDUE_NO_DATE' : state

  return (
    <DashboardPanel>
      <Box component="section" aria-labelledby="tenant-plan-summary-title" sx={styles.card}>
        <TenantPlanHero state={state} day={day} reason={reason} />
        <Box sx={styles.side}>
          <Stack direction="row" sx={styles.header}>
            <Typography id="tenant-plan-summary-title" component="h2" sx={styles.title}>
              {t('summary.title')}
            </Typography>
            <Chip
              size="small"
              color={tenantPlanStateColors[state]}
              label={t(`summary.statuses.${statusKey}`, {
                date: day ? formatCalendarDay(format, day) : '',
              })}
            />
          </Stack>
          <TrialExpiredPlanSummary
            plan={plan}
            chargedPrice={chargedPlanPrice(subscription)}
            hideTitle
          />
          <PendingChargeNotice subscription={subscription} />
          <Box sx={styles.actions}>
            {needsPayment ? (
              <Button
                variant="contained"
                onClick={() => setActivationOpen(true)}
                sx={styles.mainAction}
              >
                {t('payOneMonth')}
              </Button>
            ) : null}
            <Button
              variant="outlined"
              component={Link}
              href="/dashboard/plan"
              sx={needsPayment ? undefined : styles.mainAction}
            >
              {t('summary.change')}
            </Button>
          </Box>
        </Box>
      </Box>
      <AccessPaymentDialog open={activationOpen} onClose={() => setActivationOpen(false)} />
    </DashboardPanel>
  )
}
