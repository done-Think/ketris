import type { PublicRating, PublicReviewSummary } from '../types/directory'

export function ratingOfSummary(summary: PublicReviewSummary | null): PublicRating | null {
  return summary ? { average: summary.average, count: summary.count } : null
}
