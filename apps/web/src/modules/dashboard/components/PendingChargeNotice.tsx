'use client'

import { Alert } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { formatCurrency } from '@shared/lib/utils/format'

import { styles } from '../styles/pending-charge-notice.styles'
import type { PendingChargeNoticeProps } from '../types/tenant-plan'
import { formatCalendarDay } from '../utils/calendar-day'

export function PendingChargeNotice({ subscription }: PendingChargeNoticeProps) {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  if (subscription.pendingValue === null || subscription.pendingDueDate === null) return null

  return (
    <Alert severity="info" sx={styles.notice}>
      {t('pendingCharge', {
        value: formatCurrency(subscription.pendingValue, format.number),
        date: formatCalendarDay(format, subscription.pendingDueDate),
      })}
    </Alert>
  )
}
