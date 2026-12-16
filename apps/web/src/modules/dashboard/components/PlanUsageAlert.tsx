'use client'

import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'

import type { PlanUsageAlertProps } from '../types/tenant-plan'

export function PlanUsageAlert({ capacity }: PlanUsageAlertProps) {
  const t = useTranslations('dashboard.plan.alerts')
  const unit = capacity.usageUnit

  if (capacity.state === 'AVAILABLE') return null
  if (capacity.state === 'NEAR_LIMIT')
    return (
      <Alert severity="warning">
        {t('nearLimit', { unit, remaining: capacity.remainingUnits })}
      </Alert>
    )

  return capacity.blocksOverage ? (
    <Alert severity="error">{t('limitBlocked', { unit })}</Alert>
  ) : (
    <Alert severity="info">{t('limitOverage', { unit })}</Alert>
  )
}
