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
import { useEffect } from 'react'

import { formatCurrency } from '@shared/lib/utils/format'

import { useStartAccessPayment, useTenantAccessPlan } from '../hooks/use-tenant-access-plan'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { styles } from '../styles/access-payment-dialog.styles'
import type { AccessPaymentDialogProps } from '../types/tenant-plan'
import { SubscriptionPaymentPanel } from './SubscriptionPaymentPanel'
import { SubscriptionStartError } from './SubscriptionStartError'
import { TenantSubscriptionStatus } from './TenantSubscriptionStatus'

export function AccessPaymentDialog({ open, onClose }: AccessPaymentDialogProps) {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const plan = useTenantPlan(open).data
  const subscription = useTenantAccessPlan(open, { pollPendingPayment: open }).data
  const startPayment = useStartAccessPayment()
  const { reset } = startPayment
  const started = startPayment.data
  const accessUntil = subscription?.accessUntil
  const canPay = Boolean(subscription?.paymentAvailable)

  useEffect(() => {
    reset()
  }, [accessUntil, reset])

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="access-payment-title"
    >
      <DialogTitle id="access-payment-title">{t('activation.title')}</DialogTitle>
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
        {startPayment.isError ? <SubscriptionStartError error={startPayment.error} /> : null}
        {started ? (
          <SubscriptionPaymentPanel paymentMethod={startPayment.variables} started={started} />
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('activation.close')}</Button>
        {canPay && !started?.cardCheckout ? (
          <Button
            variant="outlined"
            disabled={startPayment.isPending}
            onClick={() => startPayment.mutate('CREDIT_CARD')}
          >
            {t('options.payWithCard')}
          </Button>
        ) : null}
        {canPay && !started?.pix ? (
          <Button
            variant="contained"
            disabled={startPayment.isPending}
            onClick={() => startPayment.mutate('PIX')}
          >
            {t('options.payWithPix')}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}
