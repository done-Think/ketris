import { singleReviewScore } from '../domain/review-rating'
import type { ReviewRecord } from '../types/review-application'
import type { ReviewModerationNotifier } from './ports/review-moderation-notifier.port'

export async function announceReceivedReviews(
  notifier: ReviewModerationNotifier,
  reviews: readonly ReviewRecord[],
  noticedBefore: (review: ReviewRecord) => boolean = () => false,
): Promise<void> {
  for (const review of reviews) {
    if (review.receivedNoticeAt === null || noticedBefore(review)) continue
    await notifier.reviewReceived({ reviewId: review.id, score: singleReviewScore(review.scores) })
  }
}
