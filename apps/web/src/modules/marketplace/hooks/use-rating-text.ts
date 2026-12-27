'use client'

import { useLocale, useTranslations } from 'next-intl'

import type { PublicRating } from '../types/review-rating'
import { formatRatingAverage } from '../utils/review-rating'

export function useRatingText() {
  const locale = useLocale()
  const t = useTranslations('marketplace.directory.rating')

  return (rating: PublicRating | undefined, emptyKey: 'noRatingShort' | 'noRating' = 'noRating') =>
    rating
      ? t('value', { average: formatRatingAverage(rating.average, locale), count: rating.count })
      : t(emptyKey)
}
