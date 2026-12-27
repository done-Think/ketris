import { defaultTimeZone } from '@/i18n/formats'
import type { AccessProfile } from '@shared/lib/auth/access-policy'

import type {
  ContractReview,
  ContractReviewCardState,
  ContractReviewCriterion,
  ContractReviewEditState,
  ContractReviewFormValues,
  ContractReviewPayload,
  ContractReviewStatus,
} from '../types/contract-review'

const REVIEWER_PROFILES: readonly AccessProfile[] = ['RENTER', 'PROPERTY_OWNER', 'INDIVIDUAL_OWNER']
const DAY_IN_MS = 24 * 60 * 60 * 1000
const calendarDay = new Intl.DateTimeFormat('en-CA', { timeZone: defaultTimeZone })

export function canReviewContracts(profile: AccessProfile | null): boolean {
  return profile !== null && REVIEWER_PROFILES.includes(profile)
}

export function contractReviewCardState(
  status: ContractReviewStatus,
): ContractReviewCardState | null {
  if (status.review) return 'reviewed'
  if (status.canReview) return 'open'
  if (status.reviewableUntil && status.period?.moment === 'CLOSING') return 'closed'
  return null
}

export function lastReviewDay(deadline: string): Date {
  return new Date(new Date(deadline).getTime() - 1)
}

export function contractReviewDaysLeft(deadline: string, now: Date): number {
  const lastDay = Date.parse(calendarDay.format(lastReviewDay(deadline)))
  return Math.max(0, Math.round((lastDay - Date.parse(calendarDay.format(now))) / DAY_IN_MS))
}

export function contractReviewEditState(
  review: ContractReview,
  now: Date,
): ContractReviewEditState {
  if (now >= new Date(review.editableUntil)) return 'expired'
  return review.canEdit ? 'editable' : 'underReview'
}

export function isContractReviewEditable(review: ContractReview, now: Date): boolean {
  return contractReviewEditState(review, now) === 'editable'
}

export function contractReviewDefaultValues(
  status: Pick<ContractReviewStatus, 'criteria' | 'optionalCriteria' | 'review'>,
  initialScore?: number,
): ContractReviewFormValues {
  const scores = new Map<ContractReviewCriterion, number | undefined>(
    status.review
      ? status.review.scores.map((item) => [item.criterion, item.score])
      : status.criteria
          .slice(0, initialScore ? 1 : 0)
          .map((criterion) => [criterion, initialScore]),
  )
  return {
    scores: Object.fromEntries(
      [...status.criteria, ...status.optionalCriteria].map((criterion) => [
        criterion,
        scores.get(criterion) ?? null,
      ]),
    ),
    comment: status.review?.comment ?? '',
  }
}

export function buildContractReviewPayload(
  criteria: readonly ContractReviewCriterion[],
  values: ContractReviewFormValues,
): ContractReviewPayload {
  return {
    scores: criteria.flatMap((criterion) => {
      const score = values.scores[criterion]
      return typeof score === 'number' ? [{ criterion, score }] : []
    }),
    comment: values.comment.trim() || null,
  }
}
