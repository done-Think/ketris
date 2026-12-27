'use client'

import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import KeyRoundedIcon from '@mui/icons-material/KeyRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded'
import { Box, LinearProgress, Typography } from '@mui/material'
import { useLocale, useTranslations } from 'next-intl'

import { REVIEW_SCORE_MAX } from '@shared/contracts/reviews/review-limits'

import { getBarStyles, getTypeIconStyles, styles } from '../../styles/public-profile-reviews.styles'
import type { PublicProfileReviewBreakdownProps } from '../../types/review-rating'
import { criterionShare, formatRatingAverage } from '../../utils/review-rating'

const reviewerTypeIcons = {
  RENTER: KeyRoundedIcon,
  LANDLORD: HomeRoundedIcon,
  VISITOR: VisibilityRoundedIcon,
} as const

export function PublicProfileReviewBreakdown({
  accentColor,
  reviewerTypes,
  criteria,
}: PublicProfileReviewBreakdownProps) {
  const t = useTranslations('marketplace.publicProfile.reviews')
  const locale = useLocale()

  return (
    <Box sx={styles.breakdown}>
      <Box>
        <Typography component="h3" sx={styles.breakdownTitle}>
          {t('byType.title')}
        </Typography>
        <Box component="ul" sx={styles.typeCards}>
          {reviewerTypes.map((rating) => {
            const Icon = reviewerTypeIcons[rating.type]
            return (
              <Box component="li" key={rating.type} sx={styles.typeCard}>
                <Box sx={getTypeIconStyles({ accentColor })}>
                  <Icon aria-hidden />
                </Box>
                <Box sx={styles.typeText}>
                  <Typography sx={styles.typeLabel}>{t(`byType.types.${rating.type}`)}</Typography>
                  {rating.average === null ? (
                    <Typography sx={styles.typePending}>
                      {rating.count === 0 ? t('byType.none') : t('byType.few')}
                    </Typography>
                  ) : (
                    <Box sx={styles.typeScore}>
                      <Typography component="span" sx={styles.typeAverage}>
                        {formatRatingAverage(rating.average, locale)}
                      </Typography>
                      <StarRoundedIcon sx={styles.typeStar} aria-hidden />
                      <Typography component="span" sx={styles.typeCount}>
                        {t('count', { count: rating.count })}
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>
      {criteria.length > 0 && (
        <Box>
          <Typography component="h3" sx={styles.breakdownTitle}>
            {t('criteria.title')}{' '}
            <Box component="span" sx={styles.breakdownHint}>
              {t('criteria.hint')}
            </Box>
          </Typography>
          <Box component="ul" sx={styles.rows} aria-label={t('criteria.title')}>
            {criteria.map((rating) => (
              <Box component="li" key={rating.criterion} sx={styles.criteriaRow}>
                <Typography component="span" sx={styles.criteriaLabel}>
                  {t(`criteria.labels.${rating.criterion}`)}
                </Typography>
                <Box sx={styles.criteriaBar}>
                  <LinearProgress
                    variant="determinate"
                    value={criterionShare(rating, REVIEW_SCORE_MAX)}
                    aria-label={t(`criteria.labels.${rating.criterion}`)}
                    sx={getBarStyles({ accentColor })}
                  />
                </Box>
                <Typography component="span" sx={styles.criteriaValue}>
                  {rating.average === null ? '—' : formatRatingAverage(rating.average, locale)}
                  <Box component="span" sx={styles.criteriaCount}>
                    {t('criteria.count', { count: rating.count })}
                  </Box>
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}
