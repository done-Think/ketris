'use client'

import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'

import { extractErrorMessage } from '@shared/utils/error-message'

import type { SubscriptionStartErrorProps } from '../types/tenant-plan'

export function SubscriptionStartError({ error }: SubscriptionStartErrorProps) {
  const t = useTranslations('dashboard.plan.subscription')

  return (
    <Alert severity="error">
      {extractErrorMessage(error, t('startError'), {
        ACCESS_PAYMENT_CHANGED: t('paymentChanged'),
        ACCESS_PAYMENT_IN_ANALYSIS: t('paymentInAnalysis'),
        PAYMENT_GATEWAY_FAILED: t('gatewayFailed'),
        PAYMENT_GATEWAY_UNAVAILABLE: t('paymentUnavailable'),
        SUBSCRIPTION_PAYER_INCOMPLETE: t('payerIncomplete'),
      })}
    </Alert>
  )
}
