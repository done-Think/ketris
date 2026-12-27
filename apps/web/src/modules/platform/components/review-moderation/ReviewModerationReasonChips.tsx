'use client'

import { Box, Chip } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { getReviewChipStyles } from '@shared/styles/review-chip.styles'

import { styles } from '../../styles/review-moderation.styles'
import type {
  ReviewModerationQueueReason,
  ReviewModerationReasonChipsProps,
} from '../../types/review-moderation'
import { reviewModerationReasonTones } from '../../utils/review-moderation'

export function ReviewModerationReasonChips({ reasons }: ReviewModerationReasonChipsProps) {
  const t = useTranslations('platform.reviewModeration')
  const formatter = useFormatter()
  const list = (items: readonly string[]) => formatter.list(items, { type: 'conjunction' })

  function label(reason: ReviewModerationQueueReason) {
    switch (reason.kind) {
      case 'FILTER':
      case 'REPLY_FILTER':
        return t(`queueReasons.${reason.kind}`, {
          flags: list(reason.flags.map((flag) => t(`flags.${flag}`))),
        })
      case 'DISPUTE':
        return t('queueReasons.DISPUTE', { reason: t(`reportReasons.${reason.reason}`) })
      case 'REPORTS':
        return t('queueReasons.REPORTS', {
          count: reason.count,
          reasons: list(reason.reasons.map((item) => t(`reportReasons.${item}`))),
        })
    }
  }

  return (
    <Box sx={styles.chips}>
      {reasons.map((reason) => (
        <Chip
          key={reason.kind}
          size="small"
          label={label(reason)}
          sx={getReviewChipStyles(reviewModerationReasonTones[reason.kind])}
        />
      ))}
    </Box>
  )
}
