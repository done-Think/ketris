'use client'

import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { Box, Chip, MenuItem, TextField } from '@mui/material'
import { useTranslations } from 'next-intl'

import {
  DIRECTORY_MIN_RATING_OPTION,
  DIRECTORY_SORTS,
} from '@shared/contracts/marketplace/directory'

import { directoryRatingFiltersSchema } from '../../schemas/directory-rating-filters-schema'
import { styles } from '../../styles/directory-rating-controls.styles'
import type { DirectoryRatingControlsProps } from '../../types/review-rating'

export function DirectoryRatingControls({
  sort,
  minRating,
  onSortChange,
  onMinRatingChange,
}: DirectoryRatingControlsProps) {
  const t = useTranslations('marketplace.directory.rating')
  const filtering = minRating !== null

  return (
    <Box sx={styles.root}>
      <TextField
        select
        size="small"
        label={t('sortLabel')}
        value={sort}
        onChange={(event) =>
          onSortChange(directoryRatingFiltersSchema.shape.sort.parse(event.target.value))
        }
        sx={styles.sort}
      >
        {DIRECTORY_SORTS.map((option) => (
          <MenuItem key={option} value={option}>
            {t(`sorts.${option}`)}
          </MenuItem>
        ))}
      </TextField>
      <Chip
        clickable
        icon={<StarRoundedIcon />}
        label={t('minRating', { rating: DIRECTORY_MIN_RATING_OPTION })}
        aria-pressed={filtering}
        onClick={() => onMinRatingChange(filtering ? null : DIRECTORY_MIN_RATING_OPTION)}
        sx={styles.chip(filtering)}
      />
    </Box>
  )
}
