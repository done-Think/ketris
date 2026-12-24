'use client'

import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined'
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded'
import { Box, Button, Rating, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { reviewRatingSx } from '@shared/styles/review-rating.styles'
import { formatReviewAge } from '@shared/utils/review-list'

import { styles } from '../../styles/public-review-comments.styles'
import type { PublicReviewCommentCardProps } from '../../types/review-comments'

export function PublicReviewCommentCard({
  comment,
  subjectName,
  subjectType,
  onReport,
}: PublicReviewCommentCardProps) {
  const t = useTranslations('marketplace.publicProfile.comments')
  const formatter = useFormatter()
  const reviewer = t(`reviewerTypes.${comment.reviewerType ?? 'CLIENT'}`)

  return (
    <Box component="li" sx={styles.card}>
      <Box sx={styles.cardHeader}>
        <Box sx={styles.meta}>
          <Typography sx={styles.metaLine}>
            <Box component="span" sx={styles.reviewer}>
              {reviewer}
            </Box>
            {' · '}
            {t('verified')}
            {' · '}
            {formatReviewAge(formatter, comment.createdAt)}
            {comment.edited ? ` · ${t('edited')}` : null}
          </Typography>
          {comment.score !== null ? (
            <Box sx={styles.stars}>
              <Rating
                readOnly
                size="small"
                value={comment.score}
                sx={reviewRatingSx}
                getLabelText={(value) => t('starLabel', { count: value })}
              />
            </Box>
          ) : null}
        </Box>
        <Button
          size="small"
          variant="text"
          startIcon={<FlagOutlinedIcon sx={styles.reportIcon} />}
          aria-label={t('report', { reviewer })}
          onClick={() => onReport(comment.id)}
          sx={styles.reportButton}
        >
          <Box component="span" sx={styles.reportLabel}>
            {t('reportShort')}
          </Box>
        </Button>
      </Box>
      <Typography sx={styles.comment}>{comment.comment}</Typography>
      {comment.reply ? (
        <Box sx={styles.reply}>
          <Typography sx={styles.replyTitle}>
            <ReplyRoundedIcon sx={styles.replyIcon} aria-hidden />
            {comment.reply.author === subjectType
              ? t('replyFrom', { name: subjectName })
              : t('replyFromAgency')}
          </Typography>
          <Typography sx={styles.replyBody}>{comment.reply.body}</Typography>
        </Box>
      ) : null}
    </Box>
  )
}
