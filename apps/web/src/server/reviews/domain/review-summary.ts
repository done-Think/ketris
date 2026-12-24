import { REVIEW_CRITERIA } from '@shared/contracts/reviews/review-criteria'

import type {
  PublishedReview,
  ReviewAverage,
  SubjectReviewSummary,
} from '../types/review-application'
import { reviewHeadlineScores } from './review-headline'
import { rateReviews } from './review-rating'

export function reviewAverages(reviews: readonly PublishedReview[]): ReviewAverage[] {
  return reviews.flatMap(({ id, scores }) => {
    const { average } = rateReviews([reviewHeadlineScores(scores)])
    return average === null ? [] : [{ reviewId: id, average }]
  })
}

export function summarizeSubjectReviews(
  subjectId: string,
  reviews: readonly PublishedReview[],
): SubjectReviewSummary {
  const scoresOf = (criterion: string) =>
    reviews.flatMap(({ scores }) =>
      scores.filter((entry) => entry.criterion === criterion).map(({ score }) => [score]),
    )

  return {
    subjectId,
    rating: rateReviews(reviews.map(({ scores }) => reviewHeadlineScores(scores))),
    sourceCount: new Set(reviews.map(({ sourceId }) => sourceId)).size,
    criteria: REVIEW_CRITERIA.flatMap((criterion) => {
      const { average, count } = rateReviews(scoresOf(criterion))
      return count > 0 ? [{ criterion, average, count }] : []
    }),
    reviewAverages: reviewAverages(reviews).map(({ average }) => average),
  }
}
