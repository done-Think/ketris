'use client'

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { formatCurrency } from '@shared/lib/utils/format'

import { useTenantPlan } from '../hooks/use-tenant-plan'
import { useStartTenantSubscription, useTenantSubscription } from '../hooks/use-tenant-subscription'
import { styles } from '../styles/subscription-activation-dialog.styles'
import type { SubscriptionActivationDialogProps } from '../types/tenant-plan'
import { SubscriptionPaymentPanel } from './SubscriptionPaymentPanel'
import { SubscriptionStartError } from './SubscriptionStartError'
import { isAccessPaid } from '../utils/tenant-plan-state'
import { TenantSubscriptionStatus } from './TenantSubscriptionStatus'

export function SubscriptionActivationDialog({ open, onClose }: SubscriptionActivationDialogProps) {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const plan = useTenantPlan(open).data
  const subscription = useTenantSubscription(open).data
  const startSubscription = useStartTenantSubscription()
  const started = startSubscription.data
  const canPay = Boolean(
    subscription && !isAccessPaid(subscription) && subscription.paymentAvailable,
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="subscription-activation-title"
    >
      <DialogTitle id="subscription-activation-title">{t('activation.title')}</DialogTitle>
      <DialogContent sx={styles.content}>
        {plan ? (
          <Box>
            <Typography sx={styles.planName}>
              {t('accountTypeValue', { accountType: plan.accountType })}
            </Typography>
            <Typography sx={styles.price}>
              {t('options.monthlyPrice', {
                price: formatCurrency(
                  subscription?.monthlyPrice ?? plan.monthlyPrice,
                  format.number,
                ),
              })}
            </Typography>
          </Box>
        ) : null}
        {subscription ? <TenantSubscriptionStatus subscription={subscription} /> : null}
        {startSubscription.isError ? (
          <SubscriptionStartError error={startSubscription.error} />
        ) : null}
        {startSubscription.data && !(subscription && isAccessPaid(subscription)) ? (
          <SubscriptionPaymentPanel
            paymentMethod={startSubscription.variables}
            started={startSubscription.data}
          />
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('activation.close')}</Button>
        {canPay && !started?.cardCheckout ? (
          <Button
            variant="outlined"
            disabled={startSubscription.isPending}
            onClick={() => startSubscription.mutate('CREDIT_CARD')}
          >
            {t('options.payWithCard')}
          </Button>
        ) : null}
        {canPay && !started?.pix ? (
          <Button
            variant="contained"
            disabled={startSubscription.isPending}
            onClick={() => startSubscription.mutate('PIX')}
          >
            {t('options.payWithPix')}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}
