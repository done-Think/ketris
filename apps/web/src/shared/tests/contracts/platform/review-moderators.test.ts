import { describe, expect, it } from 'vitest'

import {
  REVIEW_MODERATOR_ROLES,
  isReviewModeratorRole,
} from '@shared/contracts/platform/review-moderators'

describe('review moderator roles', () => {
  it('lets only the platform administrators moderate reviews', () => {
    expect(REVIEW_MODERATOR_ROLES).toEqual(['ADMIN', 'ADMIN_AGENT'])
    expect(isReviewModeratorRole('ADMIN')).toBe(true)
    expect(isReviewModeratorRole('ADMIN_AGENT')).toBe(true)
    expect(isReviewModeratorRole('AGENT')).toBe(false)
    expect(isReviewModeratorRole(undefined)).toBe(false)
  })
})
