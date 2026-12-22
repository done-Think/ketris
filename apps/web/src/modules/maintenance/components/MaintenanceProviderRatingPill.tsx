'use client'

import * as ratingStyles from '../styles/maintenance-provider-rating.styles'

import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { Box } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import type { MaintenanceProviderRatingPillProps } from '../types/maintenance-provider'
import { providerRatingTone } from '../utils/maintenance-review'

export function MaintenanceProviderRatingPill({ rating }: MaintenanceProviderRatingPillProps) {
  const t = useTranslations('dashboard.maintenance.providerRatings')
  const formatter = useFormatter()
  const tone = providerRatingTone(rating)
  if (!rating || !tone) return null
  if (rating.average === null) return <Box sx={ratingStyles.pillSx(tone)}>{t('unrated')}</Box>

  const average = formatter.number(rating.average, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  return (
    <Box sx={ratingStyles.pillSx(tone)} role="img" aria-label={t('averageLabel', { average })}>
      <StarRoundedIcon sx={ratingStyles.pillIconSx(tone)} aria-hidden />
      <span aria-hidden>{average}</span>
    </Box>
  )
}
