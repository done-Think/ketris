import { isAgencyStaff } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'

import type { ReviewActor } from '../types/review-application'

export const REVIEW_COMMENTS_DEFAULT_LIMIT = 5
export const REVIEW_COMMENTS_MAX_LIMIT = 20

export function assertCanReadTenantReviews(actor: ReviewActor): void {
  if (!isAgencyStaff(actor.role)) throw new ForbiddenError()
}

export function reviewCommentsLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isInteger(limit)) return REVIEW_COMMENTS_DEFAULT_LIMIT

  return Math.min(Math.max(limit, 1), REVIEW_COMMENTS_MAX_LIMIT)
}
