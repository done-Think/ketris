'use client'

import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'

import type { TenantSubscriptionStatusProps } from '../types/tenant-plan'
import { isAccessPaid } from '../utils/tenant-plan-state'

export function TenantSubscriptionStatus({ subscription }: TenantSubscriptionStatusProps) {
  const t = useTranslations('dashboard.plan.subscription')

  if (isAccessPaid(subscription)) return <Alert severity="success">{t('active')}</Alert>
  if (!subscription.paymentAvailable)
    return <Alert severity="warning">{t('paymentUnavailable')}</Alert>

  return (
    <Alert severity="info">
      {subscription.pendingPaymentId !== null ? t('pending') : t('required')}
    </Alert>
  )
}
