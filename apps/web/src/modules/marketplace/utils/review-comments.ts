import type { PublicReviewCommentsPage } from '../types/review-comments'

export function nextReviewPage(lastPage: PublicReviewCommentsPage): number | undefined {
  return lastPage.page * lastPage.pageSize < lastPage.total ? lastPage.page + 1 : undefined
}
