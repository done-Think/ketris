'use client'

import { Alert, Box, Button, Link as MuiLink } from '@mui/material'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'

import { styles } from '../styles/tenant-plan-page.styles'
import type { TenantPlanOverviewProps } from '../types/tenant-plan'
import { chargedPlanPrice } from '../utils/charged-plan-price'
import { needsPlanPayment, tenantPlanState } from '../utils/tenant-plan-state'
import { TenantPlanHero } from './TenantPlanHero'
import { TrialExpiredPlanSummary } from './TrialExpiredPlanSummary'

export function TenantPlanOverview({
  plan,
  subscription,
  access,
  returnPropertyId,
  isSubscribing,
  onSubscribe,
}: TenantPlanOverviewProps) {
  const t = useTranslations('dashboard.plan')
  const state = tenantPlanState({ billingExempt: plan.billingExempt, subscription, access })
  const paymentDisabled = !subscription.paymentAvailable || isSubscribing

  return (
    <DashboardPanel>
      <Box sx={styles.overview}>
        <TenantPlanHero state={state} trialEndsAt={access?.trialEndsAt} />
        <Box sx={styles.side}>
          <TrialExpiredPlanSummary
            plan={plan}
            chargedPrice={chargedPlanPrice(plan, subscription)}
          />
          {needsPlanPayment(state) ? (
            <>
              {subscription.paymentAvailable ? null : (
                <Alert severity="warning" sx={styles.unavailable}>
                  {t('subscription.paymentUnavailable')}
                </Alert>
              )}
              <Box sx={styles.actions}>
                <Button
                  variant="contained"
                  disabled={paymentDisabled}
                  onClick={() => onSubscribe('PIX')}
                  sx={styles.mainAction}
                >
                  {t('options.payWithPix')}
                </Button>
                <Button
                  variant="outlined"
                  disabled={paymentDisabled}
                  onClick={() => onSubscribe('CREDIT_CARD')}
                  sx={styles.mainAction}
                >
                  {t('options.payWithCard')}
                </Button>
              </Box>
            </>
          ) : null}
          {returnPropertyId ? (
            <MuiLink
              component={Link}
              href={{ pathname: '/dashboard/properties/[id]', params: { id: returnPropertyId } }}
              sx={styles.backToProperty}
            >
              {t('subscription.backToProperty')}
            </MuiLink>
          ) : null}
        </Box>
      </Box>
    </DashboardPanel>
  )
}
