'use client'

import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { Box, FormHelperText, Rating, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { Controller, useFormContext } from 'react-hook-form'

import { visitReviewScoreHintKeys } from '../../config/visit-review'
import { styles } from '../../styles/visit-review.styles'
import type { VisitReviewFormInput, VisitReviewScoreFieldProps } from '../../types/visit-review'

export function VisitReviewScoreField({
  name,
  role,
  personName,
  disabled,
}: VisitReviewScoreFieldProps) {
  const t = useTranslations('marketplace.visitReview')
  const labelId = useId()
  const { control } = useFormContext<VisitReviewFormInput>()

  return (
    <Box sx={styles.card}>
      <Typography sx={styles.role}>{role}</Typography>
      <Typography id={labelId} sx={styles.person}>
        {personName}
      </Typography>
      <Controller
        control={control}
        name={name}
        render={({ field, fieldState }) => (
          <Box role="radiogroup" aria-labelledby={labelId}>
            <Rating
              name={name}
              value={field.value}
              onChange={(_event, value) => field.onChange(value)}
              onBlur={field.onBlur}
              disabled={disabled}
              icon={<StarRoundedIcon fontSize="inherit" />}
              emptyIcon={<StarRoundedIcon fontSize="inherit" />}
              getLabelText={(value) => t('starLabel', { count: value })}
              emptyLabelText={t('noScore')}
              sx={styles.stars}
            />
            <Typography aria-live="polite" sx={styles.scoreHint}>
              {field.value ? t(visitReviewScoreHintKeys[field.value - 1] ?? 'scoreHints.5') : ''}
            </Typography>
            {fieldState.error ? (
              <FormHelperText error sx={styles.scoreError}>
                {fieldState.error.message}
              </FormHelperText>
            ) : null}
          </Box>
        )}
      />
    </Box>
  )
}
