import { defaultTimeZone } from '@/i18n/formats'

import type { MaintenanceProviderRating } from '../types/maintenance-provider'
import type {
  MaintenanceProviderRatingTone,
  MaintenanceTicketReview,
  MaintenanceTicketReviewCardState,
  MaintenanceTicketReviewFormValues,
  MaintenanceTicketReviewPayload,
  MaintenanceTicketReviewStatus,
  ReviewCriterion,
} from '../types/maintenance-review'

export function maintenanceReviewCardState(
  status: MaintenanceTicketReviewStatus,
): MaintenanceTicketReviewCardState | null {
  if (status.review) return 'reviewed'
  if (status.canReview) return 'open'
  if (status.reviewableUntil) return 'closed'
  return null
}

export function lastDayBefore(deadline: string): Date {
  return new Date(new Date(deadline).getTime() - 1)
}

const DAY_IN_MS = 24 * 60 * 60 * 1000
const calendarDay = new Intl.DateTimeFormat('en-CA', { timeZone: defaultTimeZone })

export function reviewDaysLeft(deadline: string, now: Date): number {
  const lastDay = Date.parse(calendarDay.format(lastDayBefore(deadline)))
  return Math.max(0, Math.round((lastDay - Date.parse(calendarDay.format(now))) / DAY_IN_MS))
}

export function isReviewEditable(review: MaintenanceTicketReview, now: Date): boolean {
  return now < new Date(review.editableUntil)
}

export function maintenanceReviewDefaultValues(
  criteria: readonly ReviewCriterion[],
  review: MaintenanceTicketReview | null,
  initialScore?: number,
): MaintenanceTicketReviewFormValues {
  const scores = new Map(
    review
      ? review.scores.map((item) => [item.criterion, item.score])
      : criteria.slice(0, initialScore ? 1 : 0).map((criterion) => [criterion, initialScore]),
  )
  return {
    scores: Object.fromEntries(
      criteria.map((criterion) => [criterion, scores.get(criterion) ?? null]),
    ),
    comment: review?.comment ?? '',
  }
}

export function buildMaintenanceReviewPayload(
  criteria: readonly ReviewCriterion[],
  values: MaintenanceTicketReviewFormValues,
): MaintenanceTicketReviewPayload {
  return {
    scores: criteria.flatMap((criterion) => {
      const score = values.scores[criterion]
      return typeof score === 'number' ? [{ criterion, score }] : []
    }),
    comment: values.comment.trim() || null,
  }
}

export function providerRatingTone(
  rating: MaintenanceProviderRating | null,
): MaintenanceProviderRatingTone | null {
  if (!rating) return null
  if (rating.lowRatingAlert) return 'alert'
  return rating.average === null ? 'unrated' : 'rated'
}
