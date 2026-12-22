'use client'

import * as ratingStyles from '../styles/maintenance-provider-rating.styles'

import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import { Box, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import type { MaintenanceProviderRatingSummaryProps } from '../types/maintenance-provider'

export function MaintenanceProviderRatingSummary({
  rating,
}: MaintenanceProviderRatingSummaryProps) {
  const t = useTranslations('dashboard.maintenance.providerRatings')
  if (!rating || (rating.average === null && !rating.lowRatingAlert)) return null

  return (
    <Typography component="div" sx={ratingStyles.metaSx}>
      {rating.lowRatingAlert && (
        <>
          <Box component="span" sx={ratingStyles.metaAlertSx}>
            <WarningAmberRoundedIcon sx={ratingStyles.metaAlertIconSx} aria-hidden />
            {t('lowRatingBadge')}
          </Box>
          <Box component="span" sx={ratingStyles.metaSeparatorSx} aria-hidden>
            ·
          </Box>
        </>
      )}
      <span>{t('ticketCount', { tickets: rating.reviewedTicketCount })}</span>
    </Typography>
  )
}
