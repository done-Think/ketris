'use client'

import * as reviewStyles from '../../styles/contract-review.styles'

import RateReviewRoundedIcon from '@mui/icons-material/RateReviewRounded'
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded'
import { Box, Button, Chip, Rating, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import type { ContractReviewInviteProps } from '../../types/contract-review'
import { contractReviewDaysLeft, lastReviewDay } from '../../utils/contract-review'

export function ContractReviewInvite({
  agencyName,
  moment,
  reviewableUntil,
  testId,
  onStart,
}: ContractReviewInviteProps) {
  const t = useTranslations('contracts.review')
  const formatter = useFormatter()
  const date = formatter.dateTime(lastReviewDay(reviewableUntil), 'short')

  return (
    <Box sx={reviewStyles.cardBodySx} data-testid={testId}>
      <Box sx={reviewStyles.cardIconSx('invite')}>
        <RateReviewRoundedIcon aria-hidden />
      </Box>
      <Box sx={reviewStyles.cardTextSx}>
        <Box sx={reviewStyles.cardTitleRowSx}>
          <Typography component="h2" sx={reviewStyles.cardTitleSx}>
            {t('invite.title', { agency: agencyName })}
          </Typography>
          <Chip
            size="small"
            icon={<ScheduleRoundedIcon />}
            label={t('invite.daysLeft', {
              count: contractReviewDaysLeft(reviewableUntil, new Date()),
            })}
            sx={reviewStyles.daysLeftChipSx}
          />
        </Box>
        <Typography sx={reviewStyles.cardDescriptionSx}>
          {t(moment === 'CLOSING' ? 'invite.closing' : 'invite.periodic', { date })}
        </Typography>
      </Box>
      <Box sx={reviewStyles.inviteActionsSx}>
        <Rating
          name={`${testId}-start`}
          value={null}
          size="large"
          sx={reviewStyles.ratingSx}
          getLabelText={(value) => t('startLabel', { count: value })}
          onChange={(_, value) => value && onStart(value)}
        />
        <Button variant="contained" onClick={() => onStart()}>
          {t('invite.action')}
        </Button>
      </Box>
    </Box>
  )
}
