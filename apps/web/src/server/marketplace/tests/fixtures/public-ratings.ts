import { vi } from 'vitest'

import type { PublicRatings } from '../../application/ports/public-ratings.port'
import type { PublicRating, PublicReviewSummary } from '../../types/directory'

export function createPublicRatings(
  ratings: Record<string, PublicRating | null> = {},
  summary: PublicReviewSummary | null = null,
): PublicRatings {
  return {
    ratingsOf: vi.fn<PublicRatings['ratingsOf']>(
      async (_subjectType, subjects) =>
        new Map(subjects.map(({ id }) => [id, ratings[id] ?? null])),
    ),
    summaryOf: vi.fn().mockResolvedValue(summary),
  }
}
