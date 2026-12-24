'use client'

import { Alert, Box, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { formats } from '@/i18n/formats'

import { useReviewModerationSubjects } from '../../hooks/use-review-moderation-subjects'
import { styles } from '../../styles/review-moderation.styles'
import type {
  ReviewModerationDetailSummaryProps,
  ReviewModerationSourceStatus,
} from '../../types/review-moderation'
import { isReviewModerationCriterion, reviewModerationMembers } from '../../utils/review-moderation'
import { ReviewModerationMember } from './ReviewModerationMember'

export function ReviewModerationDetailSummary({ detail }: ReviewModerationDetailSummaryProps) {
  const t = useTranslations('platform.reviewModeration')
  const formatter = useFormatter()
  const { subjectLabel } = useReviewModerationSubjects()
  const list = (items: readonly string[]) => formatter.list(items, { type: 'conjunction' })
  const sourceDate = (value: string) =>
    detail.source.type === 'CONTRACT'
      ? formatter.dateTime(new Date(value), { ...formats.dateTime.short, timeZone: 'UTC' })
      : formatter.dateTime(new Date(value), 'short')
  const criterion = (value: string) =>
    isReviewModerationCriterion(value) ? t(`criteria.${value}`) : value
  const sourceStatus = (value: ReviewModerationSourceStatus) =>
    t('detail.sourceStatus', { status: t(`detail.sourceStatuses.${value}`) })
  const members = reviewModerationMembers(detail)
  const source = [
    t(`detail.sourceTypes.${detail.source.type}`),
    ...(detail.source.occurredAt ? [sourceDate(detail.source.occurredAt)] : []),
    ...(detail.source.label ? [detail.source.label] : []),
    ...(detail.source.status ? [sourceStatus(detail.source.status)] : []),
  ].join(' · ')

  return (
    <>
      {detail.comment ? (
        <Typography sx={styles.quote}>{t('detail.quote', { text: detail.comment })}</Typography>
      ) : (
        <Typography sx={styles.muted}>{t('noComment')}</Typography>
      )}
      <Box component="ul" sx={styles.facts}>
        {detail.commentVisibility === 'TENANT_ONLY' ? (
          <Typography component="li" sx={styles.fact}>
            {t('detail.privateComment')}
          </Typography>
        ) : null}
        {detail.contentFlags.length > 0 ? (
          <Typography component="li" sx={styles.fact}>
            <Box component="span" sx={styles.factLabel}>
              {t('detail.filterLabel')}
            </Box>{' '}
            {list(detail.contentFlags.map((flag) => t(`flags.${flag}`)))}
          </Typography>
        ) : null}
        <Typography component="li" sx={styles.fact}>
          <Box component="span" sx={styles.factLabel}>
            {t('detail.sourceLabel')}
          </Box>{' '}
          {source}
        </Typography>
        {detail.scores.length > 1 ? (
          <Typography component="li" sx={styles.fact}>
            <Box component="span" sx={styles.factLabel}>
              {t('detail.scoresLabel')}
            </Box>{' '}
            {list(
              detail.scores.map((item) =>
                t('detail.score', { criterion: criterion(item.criterion), score: item.score }),
              ),
            )}
          </Typography>
        ) : null}
      </Box>
      {members.length > 1 ? (
        <Alert severity="info" role="note">
          {t('detail.groupNotice', {
            count: members.length,
            subjects: list(members.map(subjectLabel)),
          })}
        </Alert>
      ) : null}
      {members.map((member) => (
        <ReviewModerationMember key={member.reviewId} member={member} />
      ))}
    </>
  )
}
