import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { platformQueryKeys } from '../config/platform-query-keys'
import { reviewModerationService } from '../services/review-moderation-service'
import type {
  DecideReviewModerationVariables,
  ReviewModerationQueueQuery,
} from '../types/review-moderation'
import { usePlatformActor } from './use-platform-actor'

const summaryRefreshMs = 60_000

export function useReviewModerationQueue(query: ReviewModerationQueueQuery) {
  const actor = usePlatformActor()

  return useQuery({
    queryKey: platformQueryKeys.reviewModerationQueue(actor.key, query),
    queryFn: () => reviewModerationService.list(query),
    enabled: actor.enabled && actor.canModerateReviews,
    placeholderData: keepPreviousData,
  })
}

export function useReviewModerationSummary() {
  const actor = usePlatformActor()

  return useQuery({
    queryKey: platformQueryKeys.reviewModerationSummary(actor.key),
    queryFn: () => reviewModerationService.summary(),
    enabled: actor.enabled && actor.canModerateReviews,
    refetchInterval: summaryRefreshMs,
  })
}

export function useReviewModerationDetail(reviewId: string) {
  const actor = usePlatformActor()

  return useQuery({
    queryKey: platformQueryKeys.reviewModerationDetail(actor.key, reviewId),
    queryFn: () => reviewModerationService.detail(reviewId),
    enabled: actor.enabled && actor.canModerateReviews,
  })
}

export function useDecideReviewModeration() {
  const queryClient = useQueryClient()
  const actor = usePlatformActor()

  return useMutation({
    mutationFn: ({ reviewId, payload }: DecideReviewModerationVariables) =>
      reviewModerationService.decide(reviewId, payload),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: platformQueryKeys.reviewModeration(actor.key) }),
  })
}
