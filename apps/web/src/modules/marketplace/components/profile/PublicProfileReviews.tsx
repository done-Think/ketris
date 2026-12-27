'use client'

import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { Box, CircularProgress, LinearProgress, Typography } from '@mui/material'
import { useLocale, useTranslations } from 'next-intl'

import { REVIEW_SCORE_MAX } from '@shared/contracts/reviews/review-limits'

import {
  getAverageStyles,
  getBarStyles,
  getRingValueStyles,
  styles,
} from '../../styles/public-profile-reviews.styles'
import type { PublicProfileReviewsProps } from '../../types/review-rating'
import { formatRatingAverage, ratingDistributionRows } from '../../utils/review-rating'
import { PublicProfileReviewBreakdown } from './PublicProfileReviewBreakdown'

const ringSize = 104

export function PublicProfileReviews({
  accentColor,
  summary,
  subjectName,
  subjectType,
  children,
}: PublicProfileReviewsProps) {
  const t = useTranslations('marketplace.publicProfile.reviews')
  const locale = useLocale()

  return (
    <Box component="section" aria-labelledby="public-profile-reviews-title" sx={styles.section}>
      <Typography id="public-profile-reviews-title" component="h2" sx={styles.title}>
        {t('title')}
      </Typography>

      {summary ? (
        <>
          <Box sx={styles.body}>
            <Box sx={styles.ringColumn}>
              <Box sx={styles.ring}>
                <CircularProgress
                  variant="determinate"
                  value={100}
                  size={ringSize}
                  thickness={4}
                  sx={styles.ringTrack}
                  aria-hidden
                />
                <CircularProgress
                  variant="determinate"
                  value={(summary.average / REVIEW_SCORE_MAX) * 100}
                  size={ringSize}
                  thickness={4}
                  sx={getRingValueStyles({ accentColor })}
                  aria-hidden
                />
                <Box sx={styles.ringCenter}>
                  <Typography sx={getAverageStyles({ accentColor })}>
                    {formatRatingAverage(summary.average, locale)}
                  </Typography>
                  <Typography sx={styles.ringOutOf}>
                    {t('outOf', { max: REVIEW_SCORE_MAX })}
                  </Typography>
                </Box>
              </Box>
              <Typography sx={styles.count}>{t('count', { count: summary.count })}</Typography>
            </Box>

            <Box component="ul" sx={styles.rows} aria-label={t('distributionLabel')}>
              {ratingDistributionRows(summary.distribution).map((row) => (
                <Box component="li" key={row.stars} sx={styles.row}>
                  <Typography component="span" sx={styles.rowLabel}>
                    {row.stars}
                    <StarRoundedIcon sx={styles.rowStar} aria-hidden />
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={row.share}
                    aria-label={t('rowLabel', { stars: row.stars, count: row.count })}
                    sx={getBarStyles({ accentColor })}
                  />
                  <Typography component="span" sx={styles.rowCount}>
                    {row.count}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
          {summary.reviewerTypes.length > 0 && (
            <PublicProfileReviewBreakdown
              accentColor={accentColor}
              reviewerTypes={summary.reviewerTypes}
              criteria={summary.criteria}
            />
          )}
          <Typography sx={styles.note}>
            {t(subjectType === 'AGENCY' ? 'noteAgency' : 'note', { name: subjectName })}
          </Typography>
        </>
      ) : (
        <Typography sx={styles.empty}>
          {t(subjectType === 'AGENCY' ? 'emptyAgency' : 'empty')}
        </Typography>
      )}
      {children}
    </Box>
  )
}
