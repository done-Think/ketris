import type { ReviewAgeFormatter } from '@shared/types/review-list'

export function formatReviewAge(formatter: ReviewAgeFormatter, value: string): string {
  return formatter.relativeTime(new Date(value), Date.now())
}

export function pageAfterRemovingOne(page: number, itemsOnPage: number): number {
  return itemsOnPage === 1 && page > 1 ? page - 1 : page
}

export function reviewPageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}
