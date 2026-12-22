import { isAgencyStaff } from '@server/auth/domain/roles'

import type {
  MaintenanceProviderCandidate,
  MaintenanceProviderRating,
  SubjectReviewSummary,
} from '../types/maintenance-review'
import type { MaintenanceActor } from '../types/maintenance-ticket'
import { hasLowRatingStreak } from './maintenance-low-rating-policy'

export function canReadProviderRatings(actor: MaintenanceActor, catalogTenantId: string): boolean {
  return isAgencyStaff(actor.actorRole) && catalogTenantId === actor.actorTenantId
}

export function providerRating(
  summary: SubjectReviewSummary | undefined,
): MaintenanceProviderRating {
  return {
    average: summary?.rating.average ?? null,
    reviewCount: summary?.rating.count ?? 0,
    reviewedTicketCount: summary?.sourceCount ?? 0,
    lowRatingAlert: hasLowRatingStreak(summary?.reviewAverages ?? []),
  }
}

export function providerRatings(
  summaries: readonly SubjectReviewSummary[],
): ReadonlyMap<string, MaintenanceProviderRating> {
  return new Map(summaries.map((summary) => [summary.subjectId, providerRating(summary)]))
}

export function rankProvidersByRating(
  candidates: readonly MaintenanceProviderCandidate[],
  ratings: ReadonlyMap<string, MaintenanceProviderRating>,
): string[] {
  const averageOf = (id: string) => ratings.get(id)?.average ?? null
  const rated = candidates.filter(({ id }) => averageOf(id) !== null)
  const unrated = candidates.filter(({ id }) => averageOf(id) === null)
  rated.sort(
    (first, second) =>
      averageOf(second.id)! - averageOf(first.id)! ||
      (ratings.get(second.id)?.reviewedTicketCount ?? 0) -
        (ratings.get(first.id)?.reviewedTicketCount ?? 0),
  )

  return [...rated, ...unrated].map(({ id }) => id)
}

export function clampProviderPage(totalCount: number, page: number, pageSize: number): number {
  return Math.min(page, Math.max(1, Math.ceil(totalCount / pageSize)))
}
