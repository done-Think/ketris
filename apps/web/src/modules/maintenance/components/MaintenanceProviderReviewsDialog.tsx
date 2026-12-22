'use client'

import * as reviewStyles from '../styles/maintenance-provider-reviews.styles'

import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Rating,
  Stack,
  Typography,
} from '@mui/material'
import { REVIEW_SCORE_MAX } from '@shared/contracts/reviews/review-limits'
import { useFormatter, useTranslations } from 'next-intl'
import { maintenanceReviewCriterionIcons } from '../config/maintenance-review-criteria'
import { useMaintenanceProviderReviews } from '../hooks/use-maintenance-providers'
import { ratingSx } from '../styles/maintenance-ticket-review.styles'
import type { MaintenanceProviderReviewsDialogProps } from '../types/maintenance-provider'

export function MaintenanceProviderReviewsDialog({
  provider,
  onClose,
}: MaintenanceProviderReviewsDialogProps) {
  const t = useTranslations('dashboard.maintenance.providerRatings')
  const reviewT = useTranslations('dashboard.maintenance.review')
  const formatter = useFormatter()
  const query = useMaintenanceProviderReviews(provider.id)
  const formatAverage = (value: number) =>
    formatter.number(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const data = query.data
  const rating = data?.rating

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="maintenance-provider-reviews-title"
    >
      <DialogTitle id="maintenance-provider-reviews-title">
        {t('title', { provider: provider.name })}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          {query.isLoading && <CircularProgress aria-label={t('loading')} />}
          {query.isError && (
            <Alert
              severity="error"
              action={<Button onClick={() => query.refetch()}>{t('retry')}</Button>}
            >
              {t('loadError')}
            </Alert>
          )}
          {rating && rating.average === null && <Typography>{t('empty')}</Typography>}
          {rating && rating.average !== null && (
            <Box sx={reviewStyles.headerSx}>
              <Box sx={reviewStyles.ringSx}>
                <CircularProgress
                  variant="determinate"
                  value={100}
                  size={88}
                  thickness={4}
                  sx={reviewStyles.ringTrackSx}
                  aria-hidden
                />
                <CircularProgress
                  variant="determinate"
                  value={(rating.average / REVIEW_SCORE_MAX) * 100}
                  size={88}
                  thickness={4}
                  sx={reviewStyles.ringValueSx(rating.lowRatingAlert)}
                  aria-hidden
                />
                <Typography sx={reviewStyles.ringLabelSx} aria-hidden>
                  {formatAverage(rating.average)}
                </Typography>
              </Box>
              <Box sx={reviewStyles.headerTextSx}>
                <Rating
                  readOnly
                  value={rating.average}
                  precision={0.1}
                  sx={ratingSx}
                  aria-label={t('averageLabel', { average: formatAverage(rating.average) })}
                />
                <Typography sx={reviewStyles.summaryTextSx}>
                  {t('counts', {
                    tickets: rating.reviewedTicketCount,
                    reviews: rating.reviewCount,
                  })}
                </Typography>
                {rating.lowRatingAlert && (
                  <Chip
                    size="small"
                    icon={<WarningAmberRoundedIcon />}
                    label={t('lowRatingBadge')}
                    sx={reviewStyles.alertChipSx}
                  />
                )}
              </Box>
            </Box>
          )}
          {rating?.lowRatingAlert && <Alert severity="error">{t('lowRatingAlert')}</Alert>}
          {data && rating && rating.average !== null && (
            <>
              <Typography component="h3" sx={reviewStyles.sectionTitleSx}>
                {t('byCriterion')}
              </Typography>
              {data.criteria.map((item) => {
                const Icon = maintenanceReviewCriterionIcons[item.criterion]
                return (
                  <Box key={item.criterion} sx={reviewStyles.criterionRowSx}>
                    <Icon sx={reviewStyles.criterionIconSx} aria-hidden />
                    <Box sx={reviewStyles.criterionNameSx}>
                      <Typography component="span">
                        {reviewT(`criteria.${item.criterion}.label`)}{' '}
                      </Typography>
                      <Typography component="span" sx={reviewStyles.criterionAudienceSx}>
                        {t(`audiences.${item.criterion}`)}
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={((item.average ?? 0) / REVIEW_SCORE_MAX) * 100}
                      sx={reviewStyles.criterionBarSx}
                      aria-label={reviewT(`criteria.${item.criterion}.label`)}
                    />
                    <Typography sx={reviewStyles.criterionValueSx}>
                      {item.average === null ? t('noScore') : formatAverage(item.average)}
                    </Typography>
                  </Box>
                )
              })}
              <Typography component="h3" sx={reviewStyles.sectionTitleSx}>
                {t('latestComments')}
              </Typography>
              {data.comments.length === 0 && (
                <Typography sx={reviewStyles.summaryTextSx}>{t('noComments')}</Typography>
              )}
              {data.comments.map((comment) => (
                <Box key={comment.id} sx={reviewStyles.commentCardSx}>
                  <Box sx={reviewStyles.commentHeaderSx}>
                    <Chip
                      size="small"
                      label={t(`authors.${comment.authorRole}`)}
                      sx={reviewStyles.authorChipSx(comment.authorRole)}
                    />
                    {comment.score !== null && (
                      <Rating
                        readOnly
                        size="small"
                        value={comment.score}
                        precision={0.1}
                        sx={ratingSx}
                        aria-label={t('averageLabel', { average: formatAverage(comment.score) })}
                      />
                    )}
                    <Typography sx={reviewStyles.commentDateSx}>
                      {formatter.dateTime(new Date(comment.createdAt), 'short')}
                    </Typography>
                  </Box>
                  <Typography sx={reviewStyles.commentTextSx}>{comment.comment}</Typography>
                </Box>
              ))}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('close')}</Button>
      </DialogActions>
    </Dialog>
  )
}
