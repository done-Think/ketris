import type { PublicCriterionRating, RatingDistributionRow } from '../types/review-rating'

export function formatRatingAverage(average: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(average)
}

export function ratingShare(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 100) : 0
}

export function ratingDistributionRows(distribution: readonly number[]): RatingDistributionRow[] {
  const total = distribution.reduce((sum, count) => sum + count, 0)
  return distribution.map((count, index) => ({
    stars: 5 - index,
    count,
    share: ratingShare(count, total),
  }))
}

export function criterionShare(rating: PublicCriterionRating, max: number): number {
  return rating.average === null ? 0 : Math.round((rating.average / max) * 100)
}
