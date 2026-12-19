'use client'

import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'

import type { TenantSubscriptionStatusProps } from '../types/tenant-plan'

export function TenantSubscriptionStatus({ subscription }: TenantSubscriptionStatusProps) {
  const t = useTranslations('dashboard.plan.subscription')

  if (subscription.active) return <Alert severity="success">{t('active')}</Alert>
  if (!subscription.paymentAvailable)
    return <Alert severity="warning">{t('paymentUnavailable')}</Alert>

  return (
    <Alert severity="info">
      {subscription.status === 'PENDING' ? t('pending') : t('required')}
    </Alert>
  )
}
