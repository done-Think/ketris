import type { ProviderReviewChange, ReviewAverage } from '../types/maintenance-review'

export const LOW_RATING_MAX_AVERAGE = 2
export const LOW_RATING_STREAK_LENGTH = 2

export function trailingLowRatings(averages: readonly number[]): number {
  const lastHigh = averages.findLastIndex((average) => average > LOW_RATING_MAX_AVERAGE)
  return averages.length - 1 - lastHigh
}

export function hasLowRatingStreak(averages: readonly number[]): boolean {
  return trailingLowRatings(averages) >= LOW_RATING_STREAK_LENGTH
}

export function averagesBeforeChange(
  trail: readonly ReviewAverage[],
  change: Pick<ProviderReviewChange, 'reviewId' | 'previousAverage'>,
): number[] {
  return trail.flatMap(({ reviewId, average }) => {
    if (reviewId !== change.reviewId) return [average]
    return change.previousAverage === null ? [] : [change.previousAverage]
  })
}

export function startsLowRatingStreak(
  trail: readonly ReviewAverage[],
  change: Pick<ProviderReviewChange, 'reviewId' | 'previousAverage'>,
): boolean {
  const after = trail.map(({ average }) => average)
  return hasLowRatingStreak(after) && !hasLowRatingStreak(averagesBeforeChange(trail, change))
}
