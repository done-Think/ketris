'use client'

import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { Box, Button, Rating, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { ReviewPendingModerationAlert } from '@shared/components/reviews'
import { lastInstantBefore } from '@shared/contracts/time/time-zone-calendar'

import { styles } from '../../styles/visit-review.styles'
import type { VisitReviewThanksProps } from '../../types/visit-review'
import { firstReviewScore, lockedByModeration } from '../../utils/visit-review'

export function VisitReviewThanks({ review, onEdit }: VisitReviewThanksProps) {
  const t = useTranslations('marketplace.visitReview')
  const formatter = useFormatter()
  const parties = [
    { key: 'broker', role: t('brokerRole'), party: review.broker },
    { key: 'agency', role: t('agencyRole'), party: review.agency },
  ] as const

  return (
    <Box sx={styles.stateBox}>
      <CheckCircleRoundedIcon sx={[styles.stateIcon, styles.thanksIcon]} />
      <Typography component="h2" sx={styles.stateTitle}>
        {t('thanksTitle', { name: review.recipientName.split(' ')[0] ?? '' })}
      </Typography>
      <Typography sx={styles.stateText}>{t('thanksText')}</Typography>
      {review.moderationStatus === 'PENDING' ? <ReviewPendingModerationAlert /> : null}
      {review.moderationStatus === 'COMMENT_HIDDEN' ? (
        <ReviewPendingModerationAlert notice="commentHidden" />
      ) : null}
      {lockedByModeration(review, new Date()) ? (
        <ReviewPendingModerationAlert notice="locked" />
      ) : null}

      <Box component="dl" sx={styles.summary}>
        {parties.map(({ key, role, party }) => (
          <Box key={key} sx={styles.summaryRow}>
            <Typography component="dt" sx={styles.summaryName}>
              {role} · {party.name}
            </Typography>
            <Box component="dd" m={0}>
              <Rating
                readOnly
                size="small"
                value={firstReviewScore(party.reviewScores)}
                icon={<StarRoundedIcon sx={styles.summaryIcon} />}
                emptyIcon={<StarRoundedIcon sx={styles.summaryIcon} />}
                getLabelText={(value) => t('starLabel', { count: value })}
                sx={styles.summaryStars}
              />
            </Box>
          </Box>
        ))}
      </Box>

      {review.canEdit && review.editableUntil ? (
        <>
          <Typography sx={styles.editNote}>
            {t('editUntil', {
              date: formatter.dateTime(lastInstantBefore(new Date(review.editableUntil)), {
                day: 'numeric',
                month: 'long',
              }),
            })}
          </Typography>
          <Button variant="outlined" onClick={onEdit} sx={styles.secondary}>
            {t('edit')}
          </Button>
        </>
      ) : null}
    </Box>
  )
}
