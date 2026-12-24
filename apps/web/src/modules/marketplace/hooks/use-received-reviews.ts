'use client'

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { marketplaceQueryKeys } from '../config/marketplace-query-keys'
import { receivedReviewsService } from '../services/received-reviews-service'
import type {
  DisputeReviewVariables,
  ReceivedReviewsQuery,
  ReplyToReviewVariables,
} from '../types/received-reviews'
import { useMarketplaceActorKey } from './use-marketplace-actor-key'

export function useReceivedReviews(query: ReceivedReviewsQuery) {
  const actorKey = useMarketplaceActorKey()

  return useQuery({
    queryKey: marketplaceQueryKeys.receivedReviews(actorKey, query),
    queryFn: () => receivedReviewsService.list(query),
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export function useReplyToReview() {
  const queryClient = useQueryClient()
  const actorKey = useMarketplaceActorKey()

  return useMutation({
    mutationFn: ({ reviewId, mode, payload }: ReplyToReviewVariables) =>
      mode === 'create'
        ? receivedReviewsService.reply(reviewId, payload)
        : receivedReviewsService.updateReply(reviewId, payload),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: marketplaceQueryKeys.receivedReviewsAll(actorKey),
        }),
        queryClient.invalidateQueries({ queryKey: marketplaceQueryKeys.reviewCommentsAll() }),
      ]),
  })
}

export function useDisputeReview() {
  const queryClient = useQueryClient()
  const actorKey = useMarketplaceActorKey()

  return useMutation({
    mutationFn: ({ reviewId, payload }: DisputeReviewVariables) =>
      receivedReviewsService.dispute(reviewId, payload),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: marketplaceQueryKeys.receivedReviewsAll(actorKey),
      }),
  })
}
