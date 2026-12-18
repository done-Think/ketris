'use client'

import { Box, Button, Chip, Link as MuiLink, Stack, Typography } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'

import { Link } from '@/i18n/navigation'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { canAccessFeature, resolveAccessProfile } from '@shared/lib/auth/access-policy'
import { formatCurrency } from '@shared/lib/utils/format'

import { tenantPlanSummaryStatusColors } from '../config/tenant-plan-summary-status'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { useTenantSubscription } from '../hooks/use-tenant-subscription'
import { styles } from '../styles/tenant-plan-summary-card.styles'
import { SubscriptionActivationDialog } from './SubscriptionActivationDialog'
import { tenantPlanSummaryStatus } from '../utils/tenant-plan-summary-status'

export function TenantPlanSummaryCard() {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const { data: session } = useSession()
  const visible = canAccessFeature(
    resolveAccessProfile(session?.role, session?.accountType),
    'plan',
  )
  const plan = useTenantPlan(visible).data
  const subscription = useTenantSubscription(visible).data
  const [activationOpen, setActivationOpen] = useState(false)

  if (!visible || !plan || !subscription) return null
  const status = tenantPlanSummaryStatus(subscription)

  return (
    <DashboardPanel>
      <Box component="section" aria-labelledby="tenant-plan-summary-title" sx={styles.body}>
        <Stack spacing={0.5}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography id="tenant-plan-summary-title" variant="subtitle1" sx={styles.title}>
              {t('summary.title')}
            </Typography>
            <Chip
              size="small"
              color={tenantPlanSummaryStatusColors[status]}
              label={t(`summary.statuses.${status}`)}
            />
          </Stack>
          <Typography sx={styles.planName}>
            {t('accountTypeValue', { accountType: plan.accountType })}
          </Typography>
          <Typography sx={styles.price}>
            {t('options.monthlyPrice', {
              price: formatCurrency(plan.monthlyPrice, format.number),
            })}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} sx={styles.actions}>
          {status === 'ACTIVE' ? null : (
            <Button variant="contained" onClick={() => setActivationOpen(true)}>
              {t('summary.activate')}
            </Button>
          )}
          <MuiLink component={Link} href="/dashboard/plan" underline="none" sx={styles.change}>
            {t('summary.change')}
          </MuiLink>
        </Stack>
      </Box>
      <SubscriptionActivationDialog
        open={activationOpen}
        onClose={() => setActivationOpen(false)}
      />
    </DashboardPanel>
  )
}
