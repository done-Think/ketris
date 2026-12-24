'use client'

import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined'
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded'
import { Box, Button, Chip, Rating, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { getReviewChipStyles } from '@shared/styles/review-chip.styles'
import { reviewRatingSx } from '@shared/styles/review-rating.styles'
import { formatReviewAge } from '@shared/utils/review-list'

import { styles } from '../../styles/received-reviews.styles'
import type { ReceivedReviewRowProps } from '../../types/received-reviews'
import { receivedReviewStatusTones, receivedReviewStatuses } from '../../utils/received-reviews'
import { ReviewReplyForm } from './ReviewReplyForm'

export function ReceivedReviewRow({
  review,
  showSubject,
  replying,
  onReply,
  onCancelReply,
  onReplied,
  onDispute,
}: ReceivedReviewRowProps) {
  const t = useTranslations('marketplace.receivedReviews')
  const formatter = useFormatter()
  const { permissions, reply, dispute } = review

  return (
    <Box component="li" sx={styles.row}>
      <Box sx={styles.rowMain}>
        {showSubject ? (
          <Typography sx={styles.subject}>
            {review.subjectType === 'BROKER'
              ? t('subjects.broker', { name: review.subjectName })
              : t('subjects.agency')}
          </Typography>
        ) : null}
        <Box sx={styles.rowHeader}>
          <Typography component="span" sx={styles.reviewer}>
            {t(`reviewerTypes.${review.reviewerType ?? 'CLIENT'}`)}
          </Typography>
          <Typography component="span" sx={styles.age}>
            {formatReviewAge(formatter, review.createdAt)}
          </Typography>
          {review.score !== null ? (
            <Rating
              readOnly
              size="small"
              value={review.score}
              sx={reviewRatingSx}
              getLabelText={(value) => t('starLabel', { count: value })}
            />
          ) : null}
          {receivedReviewStatuses(review).map((status) => (
            <Chip
              key={status}
              size="small"
              label={t(`statuses.${status}`)}
              sx={getReviewChipStyles(receivedReviewStatusTones[status])}
            />
          ))}
        </Box>
        {review.commentHidden ? (
          <Typography sx={styles.mutedComment}>{t('commentHidden')}</Typography>
        ) : review.comment ? (
          <Typography sx={styles.comment}>{review.comment}</Typography>
        ) : (
          <Typography sx={styles.mutedComment}>{t('noComment')}</Typography>
        )}
        {review.comment && !review.commentPublic ? (
          <Typography sx={styles.detail}>{t('privateCommentHint')}</Typography>
        ) : null}
        {dispute ? (
          <Typography sx={styles.detail}>
            {t('disputeDetails', {
              reason: t(`reasons.${dispute.reason}`),
              details: dispute.details,
            })}
          </Typography>
        ) : null}
        {reply && !replying ? (
          <Box sx={styles.reply}>
            <Typography sx={styles.replyTitle}>
              <ReplyRoundedIcon sx={styles.replyIcon} aria-hidden />
              {showSubject && review.subjectType === 'BROKER' ? t('publicReply') : t('yourReply')}
            </Typography>
            <Typography sx={styles.replyBody}>{reply.body}</Typography>
          </Box>
        ) : null}
        {replying ? (
          <ReviewReplyForm review={review} onSaved={onReplied} onDone={onCancelReply} />
        ) : null}
      </Box>
      {!replying && (permissions.dispute || permissions.reply || permissions.editReply) ? (
        <Box sx={styles.actions}>
          {permissions.dispute ? (
            <Button
              variant="outlined"
              color="secondary"
              startIcon={<FlagOutlinedIcon sx={styles.actionIcon} />}
              onClick={onDispute}
            >
              {t('actions.dispute')}
            </Button>
          ) : null}
          {permissions.reply ? (
            <Button
              variant="contained"
              startIcon={<ReplyRoundedIcon sx={styles.actionIcon} />}
              onClick={onReply}
            >
              {t('actions.reply')}
            </Button>
          ) : null}
          {permissions.editReply ? (
            <Button variant="outlined" color="secondary" onClick={onReply}>
              {t('actions.editReply')}
            </Button>
          ) : null}
        </Box>
      ) : null}
    </Box>
  )
}
