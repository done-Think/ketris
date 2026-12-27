import 'server-only'

import { reviewsContainer } from '@server/reviews/public/reviews-container'

import type { PublicReviewComments } from '../application/ports/public-review-comments.port'

export class ReviewsPublicComments implements PublicReviewComments {
  async commentsOf(
    ...[subjectType, subject, page]: Parameters<PublicReviewComments['commentsOf']>
  ) {
    return reviewsContainer.listPublicReviewCommentsUseCase.execute({
      subject: { type: subjectType, id: subject.id, tenantId: subject.tenantId },
      page: page.page,
      pageSize: page.pageSize,
    })
  }

  async subjectOf(...[reviewId]: Parameters<PublicReviewComments['subjectOf']>) {
    return reviewsContainer.findPublicCommentSubjectUseCase.execute(reviewId)
  }

  async report(...[report]: Parameters<PublicReviewComments['report']>) {
    await reviewsContainer.reportReviewCommentUseCase.execute(report)
  }
}
