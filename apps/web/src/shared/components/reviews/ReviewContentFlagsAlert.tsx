'use client'

import { Alert, Box } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { detectReviewContentFlags } from '@shared/contracts/reviews/review-content-filter'
import { reviewFlagsAlertSx, reviewFlagsTitleSx } from '@shared/styles/review-content.styles'
import type { ReviewContentFlagsAlertProps } from '@shared/types/review-content'

export function ReviewContentFlagsAlert({ text, subject }: ReviewContentFlagsAlertProps) {
  const t = useTranslations('common.reviewContent')
  const formatter = useFormatter()
  const flags = detectReviewContentFlags(text)
  if (flags.length === 0) return null

  const found = formatter.list(
    flags.map((flag) => t(`flags.${flag}.found`)),
    { type: 'conjunction' },
  )
  const removed = formatter.list(
    flags.map((flag) => t(`flags.${flag}.removed`)),
    { type: 'conjunction' },
  )

  return (
    <Alert severity="warning" role="status" sx={reviewFlagsAlertSx}>
      <Box component="strong" sx={reviewFlagsTitleSx}>
        {t(`flagged.${subject}`, { items: found })}
      </Box>{' '}
      {t(`flaggedHint.${subject}`, { items: removed })}
    </Alert>
  )
}
