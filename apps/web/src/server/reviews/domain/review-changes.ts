import type { ReviewScoreInput } from '../types/review'
import type { ReviewChangedField } from '../types/review-application'

function sameScores(before: readonly ReviewScoreInput[], after: readonly ReviewScoreInput[]) {
  const previous = new Map(before.map(({ criterion, score }) => [criterion, score]))

  return (
    before.length === after.length &&
    after.every(({ criterion, score }) => previous.get(criterion) === score)
  )
}

export function changedReviewFields(
  before: { scores: readonly ReviewScoreInput[]; comment: string | null },
  after: { scores: readonly ReviewScoreInput[]; comment: string | null },
): ReviewChangedField[] {
  const fields: ReviewChangedField[] = []
  if (!sameScores(before.scores, after.scores)) fields.push('scores')
  if (before.comment !== after.comment) fields.push('comment')

  return fields
}
