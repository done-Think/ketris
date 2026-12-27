'use client'

import { Link as MuiLink, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { reviewRulesHref } from '@shared/config/review-rules'
import { reviewRulesLinkSx, reviewRulesNoteSx } from '@shared/styles/review-content.styles'

export function ReviewRulesNote() {
  const t = useTranslations('common.reviewContent')

  return (
    <Typography sx={reviewRulesNoteSx}>
      {t.rich('rules', {
        link: (chunks) => (
          <MuiLink component={Link} href={reviewRulesHref} target="_blank" sx={reviewRulesLinkSx}>
            {chunks}
          </MuiLink>
        ),
      })}
    </Typography>
  )
}
