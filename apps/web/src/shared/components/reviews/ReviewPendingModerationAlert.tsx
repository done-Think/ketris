'use client'

import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'

import { reviewPendingAlertSx } from '@shared/styles/review-content.styles'
import type { ReviewPendingModerationAlertProps } from '@shared/types/review-content'

export function ReviewPendingModerationAlert({
  notice = 'pending',
}: ReviewPendingModerationAlertProps) {
  const t = useTranslations('common.reviewContent')

  return (
    <Alert severity="info" sx={reviewPendingAlertSx}>
      {t(notice)}
    </Alert>
  )
}
