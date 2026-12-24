'use client'

import { Alert } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import type { TenantSubscriptionStatusProps } from '../types/tenant-plan'
import { formatCalendarDay } from '../utils/calendar-day'
import { PendingChargeNotice } from './PendingChargeNotice'

export function TenantSubscriptionStatus({ subscription }: TenantSubscriptionStatusProps) {
  const t = useTranslations('dashboard.plan.subscription')
  const format = useFormatter()
  const hasPaidAccess = subscription.hasAccess && subscription.accessUntil !== null

  return (
    <>
      {hasPaidAccess ? (
        <Alert severity="success">
          {t('active', { date: formatCalendarDay(format, subscription.accessUntil as string) })}
        </Alert>
      ) : null}
      {!subscription.paymentAvailable ? (
        <Alert severity="warning">{t('paymentUnavailable')}</Alert>
      ) : null}
      {subscription.paymentAvailable &&
      subscription.pendingPaymentId !== null &&
      subscription.pendingDueDate === null ? (
        <Alert severity="info">{t('pending')}</Alert>
      ) : null}
      {subscription.paymentAvailable ? <PendingChargeNotice subscription={subscription} /> : null}
      {subscription.paymentAvailable && !hasPaidAccess && subscription.pendingPaymentId === null ? (
        <Alert severity="info">{t('required')}</Alert>
      ) : null}
    </>
  )
}
