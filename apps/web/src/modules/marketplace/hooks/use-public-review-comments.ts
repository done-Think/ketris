'use client'

import { useInfiniteQuery, useMutation } from '@tanstack/react-query'

import { PUBLIC_REVIEW_COMMENTS_PAGE_SIZE } from '@shared/contracts/reviews/review-moderation'

import { marketplaceQueryKeys } from '../config/marketplace-query-keys'
import { reviewCommentsService } from '../services/review-comments-service'
import type {
  PublicReviewCommentsSubject,
  ReportReviewCommentVariables,
} from '../types/review-comments'
import { nextReviewPage } from '../utils/review-comments'

export function usePublicReviewComments(subject: PublicReviewCommentsSubject, profileId: string) {
  return useInfiniteQuery({
    queryKey: marketplaceQueryKeys.reviewComments(subject, profileId),
    queryFn: ({ pageParam }) =>
      reviewCommentsService.list({
        subject,
        profileId,
        page: pageParam,
        pageSize: PUBLIC_REVIEW_COMMENTS_PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: nextReviewPage,
    retry: false,
  })
}

export function useReportReviewComment() {
  return useMutation({
    mutationFn: ({ reviewId, payload }: ReportReviewCommentVariables) =>
      reviewCommentsService.report(reviewId, payload),
  })
}
