export const LOW_RATING_MAX_AVERAGE = 2
export const LOW_RATING_STREAK_LENGTH = 2

export function trailingLowRatings(averages: readonly number[]): number {
  const lastHigh = averages.findLastIndex((average) => average > LOW_RATING_MAX_AVERAGE)
  return averages.length - 1 - lastHigh
}

export function hasLowRatingStreak(averages: readonly number[]): boolean {
  return trailingLowRatings(averages) >= LOW_RATING_STREAK_LENGTH
}
