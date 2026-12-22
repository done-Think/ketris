import {
  calendarDateInTimeZone,
  dayBoundsInTimeZone,
  middayInTimeZone,
} from '@shared/contracts/time/time-zone-calendar'
import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_SCORE_MAX,
  REVIEW_SCORE_MIN,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'

import type { ReviewCriterion, ReviewScoreInput } from '../types/review'
import {
  ReviewCommentTooLongError,
  ReviewCriteriaMismatchError,
  ReviewEditWindowClosedError,
  ReviewInvalidScoreError,
  ReviewNotEligibleError,
  ReviewWindowClosedError,
} from './errors'

export const REVIEW_WINDOW_DAYS = 30
export const REVIEW_EDIT_WINDOW_DAYS = 7
export const REVIEW_ATTEMPTS_PER_HOUR = 20

function endOfBusinessDayAfter(start: Date, days: number): Date {
  const calendarDate = calendarDateInTimeZone(start)
  calendarDate.setUTCDate(calendarDate.getUTCDate() + days)

  return dayBoundsInTimeZone(middayInTimeZone(calendarDate)).end
}

export function reviewDeadline(eventAt: Date): Date {
  return endOfBusinessDayAfter(eventAt, REVIEW_WINDOW_DAYS)
}

export function reviewEditDeadline(createdAt: Date): Date {
  return endOfBusinessDayAfter(createdAt, REVIEW_EDIT_WINDOW_DAYS)
}

export function assertReviewWindowOpen(eventAt: Date, now: Date): void {
  if (now < eventAt) throw new ReviewNotEligibleError()
  if (now >= reviewDeadline(eventAt)) throw new ReviewWindowClosedError()
}

export function isReviewWindowOpen(eventAt: Date | null, now: Date): boolean {
  return eventAt !== null && now >= eventAt && now < reviewDeadline(eventAt)
}

export function assertReviewEditable(createdAt: Date, now: Date): void {
  if (now >= reviewEditDeadline(createdAt)) throw new ReviewEditWindowClosedError()
}

function isValidScore(score: number): boolean {
  return Number.isInteger(score) && score >= REVIEW_SCORE_MIN && score <= REVIEW_SCORE_MAX
}

export function normalizeReviewScores(
  scores: readonly ReviewScoreInput[],
  criteria: readonly ReviewCriterion[],
  optionalCriteria: readonly ReviewCriterion[] = [],
): ReviewScoreInput[] {
  if (scores.some(({ score }) => !isValidScore(score))) throw new ReviewInvalidScoreError()

  const allowed = [...criteria, ...optionalCriteria]
  const byCriterion = new Map(scores.map((entry) => [entry.criterion, entry.score]))
  const sameCriteria =
    byCriterion.size === scores.length &&
    criteria.every((criterion) => byCriterion.has(criterion)) &&
    scores.every(({ criterion }) => allowed.includes(criterion))
  if (!sameCriteria) throw new ReviewCriteriaMismatchError()

  return [...scores].sort(
    (first, second) => allowed.indexOf(first.criterion) - allowed.indexOf(second.criterion),
  )
}

export function normalizeReviewComment(comment: string | null | undefined): string | null {
  const trimmed = comment?.trim() ?? ''
  if (!trimmed) return null
  if (reviewCommentLength(trimmed) > REVIEW_COMMENT_MAX_LENGTH)
    throw new ReviewCommentTooLongError()

  return trimmed
}
