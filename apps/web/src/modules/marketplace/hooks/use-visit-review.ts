'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { marketplaceQueryKeys } from '../config/marketplace-query-keys'
import { visitReviewService } from '../services/visit-review-service'
import type { VisitReviewMutationInput } from '../types/visit-review'

export function useVisitReview(token: string) {
  return useQuery({
    queryKey: marketplaceQueryKeys.visitReview(token),
    queryFn: () => visitReviewService.get(token),
    retry: false,
  })
}

export function useSaveVisitReview(token: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ mode, payload }: VisitReviewMutationInput) =>
      mode === 'create'
        ? visitReviewService.submit(token, payload)
        : visitReviewService.update(token, payload),
    onSuccess: (review) => {
      queryClient.setQueryData(marketplaceQueryKeys.visitReview(token), review)
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: marketplaceQueryKeys.visitReview(token) }),
  })
}
