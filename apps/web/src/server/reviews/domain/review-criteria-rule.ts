import {
  CONTRACT_REVIEW_OPTIONAL_CRITERIA,
  CONTRACT_REVIEW_REQUIRED_CRITERIA,
} from '@shared/contracts/reviews/contract-review'

import type { ReviewCriterion } from '../types/review'
import type { ReviewCriteriaRule, ReviewRecord } from '../types/review-application'

export function editableReviewCriteria(
  review: Pick<ReviewRecord, 'source' | 'scores'>,
): ReviewCriteriaRule {
  if (review.source.type === 'CONTRACT')
    return {
      required: [...CONTRACT_REVIEW_REQUIRED_CRITERIA],
      optional: [...CONTRACT_REVIEW_OPTIONAL_CRITERIA],
    }

  return {
    required: review.scores.map(({ criterion }): ReviewCriterion => criterion),
    optional: [],
  }
}
