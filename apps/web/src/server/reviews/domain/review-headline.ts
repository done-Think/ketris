import { HEADLINE_REVIEW_CRITERION } from '@shared/contracts/reviews/review-criteria'

import type { ReviewScoreInput } from '../types/review'

export function reviewHeadlineScores(scores: readonly ReviewScoreInput[]): number[] {
  const headline = scores.find(({ criterion }) => criterion === HEADLINE_REVIEW_CRITERION)
  return headline ? [headline.score] : scores.map(({ score }) => score)
}

export function headlineFirst<Score extends ReviewScoreInput>(scores: readonly Score[]): Score[] {
  const isHeadline = (entry: Score) => Number(entry.criterion === HEADLINE_REVIEW_CRITERION)
  return [...scores].sort((first, second) => isHeadline(second) - isHeadline(first))
}
