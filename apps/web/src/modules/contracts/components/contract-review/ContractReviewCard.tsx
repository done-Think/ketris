'use client'

import * as reviewStyles from '../../styles/contract-review.styles'

import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded'
import { Box, Button, Chip, Rating, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'

import { ReviewPendingModerationAlert } from '@shared/components/reviews'

import { useContractReview } from '../../hooks/use-contract-review'
import type { ContractReviewCardProps } from '../../types/contract-review'
import {
  contractReviewCardState,
  contractReviewEditState,
  lastReviewDay,
} from '../../utils/contract-review'
import { ContractReviewDialog } from './ContractReviewDialog'
import { ContractReviewInvite } from './ContractReviewInvite'

export function ContractReviewCard({ target }: ContractReviewCardProps) {
  const t = useTranslations('contracts.review')
  const formatter = useFormatter()
  const [dialog, setDialog] = useState<{ initialScore?: number } | null>(null)
  const { data: status } = useContractReview(target.contractId)
  const state = status ? contractReviewCardState(status) : null
  if (!status || !state) return null

  const review = status.review
  const editState = review ? contractReviewEditState(review, new Date()) : null
  const editable = editState === 'editable'
  const formatDay = (deadline: string) => formatter.dateTime(lastReviewDay(deadline), 'short')
  const formatScore = (score: number) =>
    formatter.number(score, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const moment = status.period?.moment ?? 'PERIODIC'
  const agency = target.agencyName

  return (
    <Box
      sx={state === 'open' ? reviewStyles.inviteCardSx : reviewStyles.cardSx}
      data-testid="contract-review-card"
    >
      {state === 'open' && status.reviewableUntil && (
        <ContractReviewInvite
          agencyName={agency}
          moment={moment}
          reviewableUntil={status.reviewableUntil}
          testId="contract-review-invite"
          onStart={(initialScore) => setDialog({ initialScore })}
        />
      )}
      {state !== 'open' && (
        <Box sx={reviewStyles.cardBodySx}>
          <Box sx={reviewStyles.cardIconSx(review ? 'done' : 'closed')}>
            {review ? <VerifiedRoundedIcon aria-hidden /> : <EventBusyRoundedIcon aria-hidden />}
          </Box>
          <Box sx={reviewStyles.cardTextSx}>
            <Typography component="h2" sx={reviewStyles.cardTitleSx}>
              {t(`${state}.title`, { agency, moment })}
            </Typography>
            <Typography sx={reviewStyles.cardDescriptionSx}>
              {review && editable
                ? t('reviewed.editableUntil', { date: formatDay(review.editableUntil) })
                : null}
              {editState === 'expired' ? t('reviewed.locked') : null}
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
            {review?.moderationStatus === 'PENDING' && (
              <Box sx={reviewStyles.pendingAlertSx}>
                <ReviewPendingModerationAlert />
              </Box>
            )}
            {review?.moderationStatus === 'COMMENT_HIDDEN' && (
              <Box sx={reviewStyles.pendingAlertSx}>
                <ReviewPendingModerationAlert notice="commentHidden" />
              </Box>
            )}
            {editState === 'underReview' && review?.moderationStatus !== 'PENDING' && (
              <Box sx={reviewStyles.pendingAlertSx}>
                <ReviewPendingModerationAlert notice="locked" />
              </Box>
            )}
          </Box>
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
                <Button variant="outlined" onClick={() => setDialog({})}>
                  {t('edit')}
                </Button>
              )}
            </Box>
          )}
        </Box>
      )}
      {dialog && (
        <ContractReviewDialog
          target={target}
          status={status}
          initialScore={dialog.initialScore}
          onClose={() => setDialog(null)}
        />
      )}
    </Box>
  )
}
