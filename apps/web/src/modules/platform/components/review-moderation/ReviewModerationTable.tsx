'use client'

import {
  Box,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { useFormatter, useTranslations } from 'next-intl'

import { getReviewChipStyles } from '@shared/styles/review-chip.styles'
import { formatReviewAge } from '@shared/utils/review-list'

import { useReviewModerationSubjects } from '../../hooks/use-review-moderation-subjects'
import { styles } from '../../styles/review-moderation.styles'
import type {
  ReviewModerationQueueItem,
  ReviewModerationTableProps,
} from '../../types/review-moderation'
import {
  reviewModerationQueueDate,
  reviewModerationQueueSubjects,
  reviewModerationStatusTones,
} from '../../utils/review-moderation'
import { ReviewModerationReasonChips } from './ReviewModerationReasonChips'

export function ReviewModerationTable({ tab, items, onAnalyze }: ReviewModerationTableProps) {
  const t = useTranslations('platform.reviewModeration')
  const formatter = useFormatter()
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const { subjectsLabel } = useReviewModerationSubjects()
  const subject = (item: ReviewModerationQueueItem) =>
    subjectsLabel(reviewModerationQueueSubjects(item), item.tenantName)
  const since = (item: ReviewModerationQueueItem) =>
    formatReviewAge(formatter, reviewModerationQueueDate(item, tab))
  const status = (item: ReviewModerationQueueItem) => (
    <Chip
      size="small"
      label={t(`statuses.${item.moderationStatus}`)}
      sx={getReviewChipStyles(reviewModerationStatusTones[item.moderationStatus])}
    />
  )
  const analyze = (item: ReviewModerationQueueItem) => (
    <Button
      variant={tab === 'pending' ? 'contained' : 'outlined'}
      size="small"
      onClick={() => onAnalyze(item.reviewId)}
      aria-label={t('analyzeLabel', { subject: subject(item) })}
    >
      {t(tab === 'pending' ? 'analyze' : 'view')}
    </Button>
  )

  if (isMobile)
    return (
      <Box component="ul" sx={styles.mobileList}>
        {items.map((item) => (
          <Box component="li" key={item.reviewId} sx={styles.mobileItem}>
            <ReviewModerationReasonChips reasons={item.reasons} />
            <Typography sx={styles.mobileExcerpt}>{item.excerpt ?? t('noComment')}</Typography>
            <Typography sx={styles.mobileMeta}>
              {subject(item)} · {since(item)}
            </Typography>
            <Box sx={styles.mobileFooter}>
              {status(item)}
              {analyze(item)}
            </Box>
          </Box>
        ))}
      </Box>
    )

  return (
    <TableContainer sx={styles.tableContainer}>
      <Table size="small" aria-label={t('tableLabel')}>
        <TableHead>
          <TableRow>
            <TableCell sx={styles.headCell}>{t('columns.reasons')}</TableCell>
            <TableCell sx={styles.headCell}>{t('columns.excerpt')}</TableCell>
            <TableCell sx={styles.headCell}>{t('columns.subject')}</TableCell>
            <TableCell sx={styles.headCell}>{t(`columns.since.${tab}`)}</TableCell>
            <TableCell sx={styles.headCell}>{t('columns.status')}</TableCell>
            <TableCell sx={styles.headCell}>
              <Box component="span" sx={styles.visuallyHidden}>
                {t('columns.actions')}
              </Box>
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.reviewId} hover>
              <TableCell sx={styles.cell}>
                <ReviewModerationReasonChips reasons={item.reasons} />
              </TableCell>
              <TableCell sx={styles.excerptCell}>{item.excerpt ?? t('noComment')}</TableCell>
              <TableCell sx={styles.subjectCell}>{subject(item)}</TableCell>
              <TableCell sx={styles.nowrapCell}>{since(item)}</TableCell>
              <TableCell sx={styles.cell}>{status(item)}</TableCell>
              <TableCell sx={styles.actionCell}>{analyze(item)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
