'use client'

import * as reviewStyles from '../../styles/maintenance-ticket-review.styles'

import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded'
import RateReviewRoundedIcon from '@mui/icons-material/RateReviewRounded'
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded'
import { Box, Button, Chip, Rating, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import { useMaintenanceTicketReview } from '../../hooks/use-maintenance-review'
import {
  cardSx,
  cardTitleSx,
  secondaryButtonSx,
} from '../../styles/maintenance-ticket-detail.styles'
import type { MaintenanceTicketReviewCardProps } from '../../types/maintenance-review'
import {
  isReviewEditable,
  lastDayBefore,
  maintenanceReviewCardState,
  reviewDaysLeft,
} from '../../utils/maintenance-review'
import { MaintenanceTicketReviewDialog } from './MaintenanceTicketReviewDialog'

const cardIcons = {
  open: RateReviewRoundedIcon,
  reviewed: VerifiedRoundedIcon,
  closed: EventBusyRoundedIcon,
} as const

const iconTones = { open: 'invite', reviewed: 'done', closed: 'closed' } as const

export function MaintenanceTicketReviewCard({ ticket }: MaintenanceTicketReviewCardProps) {
  const t = useTranslations('dashboard.maintenance.review')
  const formatter = useFormatter()
  const [dialog, setDialog] = useState<{ initialScore?: number } | null>(null)
  const { data: status } = useMaintenanceTicketReview(ticket.id)
  const state = status ? maintenanceReviewCardState(status) : null
  if (!status || !state) return null

  const now = new Date()
  const provider = ticket.provider?.name ?? t('providerFallback')
  const formatDay = (deadline: string) => formatter.dateTime(lastDayBefore(deadline), 'short')
  const formatScore = (score: number) =>
    formatter.number(score, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const review = status.review
  const editable = review ? isReviewEditable(review, now) : false
  const Icon = cardIcons[state]

  return (
    <Box
      sx={state === 'open' ? reviewStyles.inviteCardSx : cardSx}
      data-testid="maintenance-ticket-review-card"
    >
      <Box sx={reviewStyles.cardBodySx}>
        <Box sx={reviewStyles.cardIconSx(iconTones[state])}>
          <Icon aria-hidden />
        </Box>
        <Box sx={reviewStyles.cardTextSx}>
          <Typography component="h2" sx={cardTitleSx}>
            {t(`${state}.title`, { provider })}
          </Typography>
          <Typography sx={reviewStyles.cardDescriptionSx}>
            {state === 'open' && status.reviewableUntil
              ? t('open.description', { date: formatDay(status.reviewableUntil) })
              : null}
            {review && editable
              ? t('reviewed.editableUntil', { date: formatDay(review.editableUntil) })
              : null}
            {review && !editable ? t('reviewed.locked') : null}
            {state === 'closed' ? t('closed.description') : null}
          </Typography>
          {review && (
            <Box sx={reviewStyles.scoreChipsSx}>
              {review.scores.map((item) => (
                <Chip
                  key={item.criterion}
                  size="small"
                  icon={<StarRoundedIcon />}
                  label={t('criterionScore', {
                    criterion: t(`criteria.${item.criterion}.label`),
                    score: item.score,
                  })}
                  sx={reviewStyles.scoreChipSx}
                />
              ))}
            </Box>
          )}
          {review?.comment && (
            <Typography sx={reviewStyles.reviewCommentSx}>
              {t('quotedComment', { comment: review.comment })}
            </Typography>
          )}
        </Box>
        {state === 'open' && status.reviewableUntil && (
          <Box sx={reviewStyles.inviteActionsSx}>
            <Rating
              name={`maintenance-ticket-review-start-${ticket.id}`}
              value={null}
              size="large"
              sx={reviewStyles.ratingSx}
              getLabelText={(value) => t('startLabel', { count: value })}
              onChange={(_, value) => value && setDialog({ initialScore: value })}
            />
            <Chip
              size="small"
              icon={<ScheduleRoundedIcon />}
              label={t('open.daysLeft', {
                count: reviewDaysLeft(status.reviewableUntil, now),
              })}
              sx={reviewStyles.daysLeftChipSx}
            />
          </Box>
        )}
        {review?.score != null && (
          <Box sx={reviewStyles.averageColumnSx}>
            <Typography sx={reviewStyles.averageNumberSx}>{formatScore(review.score)}</Typography>
            <Rating
              readOnly
              size="small"
              value={review.score}
              precision={0.1}
              sx={reviewStyles.ratingSx}
              aria-label={t('averageLabel', { score: formatScore(review.score) })}
            />
            {editable && (
              <Button variant="outlined" sx={secondaryButtonSx} onClick={() => setDialog({})}>
                {t('edit')}
              </Button>
            )}
          </Box>
        )}
      </Box>
      {dialog && (
        <MaintenanceTicketReviewDialog
          ticket={ticket}
          status={status}
          initialScore={dialog.initialScore}
          onClose={() => setDialog(null)}
        />
      )}
    </Box>
  )
}
