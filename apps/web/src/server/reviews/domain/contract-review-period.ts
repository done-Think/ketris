import {
  CONTRACT_REVIEW_CLOSING_PERIOD,
  CONTRACT_REVIEW_INTERVAL_MONTHS,
} from '@shared/contracts/reviews/contract-review'
import { dayBoundsInTimeZone, middayInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import type { ContractReviewPeriod, ContractReviewTimeline } from '../types/contract-review'

function calendarDateOf(dateOnly: Date): Date {
  return new Date(
    Date.UTC(dateOnly.getUTCFullYear(), dateOnly.getUTCMonth(), dateOnly.getUTCDate()),
  )
}

export function addCalendarMonths(calendarDate: Date, months: number): Date {
  const year = calendarDate.getUTCFullYear()
  const month = calendarDate.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

  return new Date(Date.UTC(year, month, Math.min(calendarDate.getUTCDate(), lastDay)))
}

export function contractReviewPeriodOpening(startDate: Date, semester: number): Date {
  const anniversary = addCalendarMonths(
    calendarDateOf(startDate),
    semester * CONTRACT_REVIEW_INTERVAL_MONTHS,
  )
  return dayBoundsInTimeZone(middayInTimeZone(anniversary)).start
}

export function currentContractReviewPeriod(
  timeline: ContractReviewTimeline,
  now: Date,
): ContractReviewPeriod | null {
  if (timeline.status === 'CLOSED' && timeline.closedAt)
    return timeline.closedAt <= now
      ? { key: CONTRACT_REVIEW_CLOSING_PERIOD, moment: 'CLOSING', opensAt: timeline.closedAt }
      : null
  if (timeline.status !== 'ACTIVE') return null

  let current: ContractReviewPeriod | null = null
  for (let semester = 1; ; semester += 1) {
    const opensAt = contractReviewPeriodOpening(timeline.startDate, semester)
    if (opensAt > now) return current
    current = { key: `S${semester}`, moment: 'PERIODIC', opensAt }
  }
}
