'use client'

import { Alert, Box, Button, Link as MuiLink } from '@mui/material'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'

import { styles } from '../styles/tenant-plan-page.styles'
import type { TenantPlanOverviewProps } from '../types/tenant-plan'
import { planReferenceDay } from '../utils/calendar-day'
import { chargedPlanPrice } from '../utils/charged-plan-price'
import { needsPlanPayment, overdueReason, tenantPlanState } from '../utils/tenant-plan-state'
import { PendingChargeNotice } from './PendingChargeNotice'
import { TenantPlanHero } from './TenantPlanHero'
import { TrialExpiredPlanSummary } from './TrialExpiredPlanSummary'

export function TenantPlanOverview({
  plan,
  subscription,
  access,
  returnPropertyId,
  onPay,
}: TenantPlanOverviewProps) {
  const t = useTranslations('dashboard.plan')
  const state = tenantPlanState({ billingExempt: plan.billingExempt, subscription, access })

  return (
    <DashboardPanel>
      <Box sx={styles.overview}>
        <TenantPlanHero
          state={state}
          day={planReferenceDay(subscription, access)}
          reason={overdueReason({ accessUntil: subscription.accessUntil, access })}
        />
        <Box sx={styles.side}>
          <TrialExpiredPlanSummary plan={plan} chargedPrice={chargedPlanPrice(subscription)} />
          <PendingChargeNotice subscription={subscription} />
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
                  disabled={!subscription.paymentAvailable}
                  onClick={onPay}
                  sx={styles.mainAction}
                >
                  {t('payOneMonth')}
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
