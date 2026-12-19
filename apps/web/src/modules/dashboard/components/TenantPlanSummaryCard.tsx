'use client'

import { Box, Button, Chip, Stack, Typography } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { Link } from '@/i18n/navigation'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { canAccessFeature, resolveAccessProfile } from '@shared/lib/auth/access-policy'

import { tenantPlanStateColors } from '../config/tenant-plan-state'
import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { useTenantSubscription } from '../hooks/use-tenant-subscription'
import { styles } from '../styles/tenant-plan-summary-card.styles'
import { chargedPlanPrice } from '../utils/charged-plan-price'
import { needsPlanPayment, tenantPlanState } from '../utils/tenant-plan-state'
import { SubscriptionActivationDialog } from './SubscriptionActivationDialog'
import { TenantPlanHero } from './TenantPlanHero'
import { TrialExpiredPlanSummary } from './TrialExpiredPlanSummary'

export function TenantPlanSummaryCard() {
  const t = useTranslations('dashboard.plan')
  const { data: session } = useSession()
  const visible = canAccessFeature(
    resolveAccessProfile(session?.role, session?.accountType),
    'plan',
  )
  const plan = useTenantPlan(visible).data
  const subscription = useTenantSubscription(visible).data
  const accessQuery = useTenantAccess(visible)
  const [activationOpen, setActivationOpen] = useState(false)

  if (!visible || !plan || !subscription || accessQuery.isPending) return null
  const state = tenantPlanState({
    billingExempt: plan.billingExempt,
    subscription,
    access: accessQuery.data,
  })
  const needsPayment = needsPlanPayment(state)

  return (
    <DashboardPanel>
      <Box component="section" aria-labelledby="tenant-plan-summary-title" sx={styles.card}>
        <TenantPlanHero state={state} trialEndsAt={accessQuery.data?.trialEndsAt} />
        <Box sx={styles.side}>
          <Stack direction="row" sx={styles.header}>
            <Typography id="tenant-plan-summary-title" component="h2" sx={styles.title}>
              {t('summary.title')}
            </Typography>
            <Chip
              size="small"
              color={tenantPlanStateColors[state]}
              label={t(`summary.statuses.${state}`)}
            />
          </Stack>
          <TrialExpiredPlanSummary
            plan={plan}
            chargedPrice={chargedPlanPrice(plan, subscription)}
            hideTitle
          />
          <Box sx={styles.actions}>
            {needsPayment ? (
              <Button
                variant="contained"
                onClick={() => setActivationOpen(true)}
                sx={styles.mainAction}
              >
                {t('summary.activate')}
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
      <SubscriptionActivationDialog
        open={activationOpen}
        onClose={() => setActivationOpen(false)}
      />
    </DashboardPanel>
  )
}
