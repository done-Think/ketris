import type { ReviewRating, ReviewScoreInput } from '../types/review'
import { reviewHeadlineScores } from './review-headline'

export const PUBLIC_RATING_MINIMUM_REVIEWS = 3

function greatestCommonDivisor(first: number, second: number): number {
  return second === 0 ? first : greatestCommonDivisor(second, first % second)
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function rateReviews(reviewScores: readonly (readonly number[])[]): ReviewRating {
  const rated = reviewScores.filter((scores) => scores.length > 0)
  if (rated.length === 0) return { average: null, count: 0 }

  const commonDenominator = rated.reduce(
    (multiple, scores) =>
      (multiple * scores.length) / greatestCommonDivisor(multiple, scores.length),
    1,
  )
  const numerator = sum(rated.map((scores) => sum(scores) * (commonDenominator / scores.length)))
  const denominator = commonDenominator * rated.length
  const tenths = Math.floor((numerator * 20 + denominator) / (denominator * 2))

  return { average: tenths / 10, count: rated.length }
}

export function reviewScoreDistribution(reviewScores: readonly (readonly number[])[]): number[] {
  const distribution = [0, 0, 0, 0, 0]
  for (const scores of reviewScores) {
    const { average } = rateReviews([scores])
    if (average === null) continue
    const rounded = Math.min(Math.max(Math.floor(average + 0.5), 1), 5)
    distribution[5 - rounded] += 1
  }
  return distribution
}

export function publicReviewRating(rating: ReviewRating): ReviewRating | null {
  return rating.count >= PUBLIC_RATING_MINIMUM_REVIEWS ? rating : null
}

export function singleReviewScore(scores: readonly ReviewScoreInput[]): number | null {
  return rateReviews([reviewHeadlineScores(scores)]).average
}
