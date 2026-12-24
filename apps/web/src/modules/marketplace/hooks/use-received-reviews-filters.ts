'use client'

import { useSearchParams } from 'next/navigation'

import { useRouter } from '@/i18n/navigation'
import { RECEIVED_REVIEWS_FILTER_PARAM } from '@shared/contracts/reviews/review-moderation'

import { receivedReviewsFiltersSchema } from '../schemas/received-reviews-filters-schema'
import type {
  ReceivedReviewsEditorPathname,
  ReceivedReviewsUrlState,
} from '../types/received-reviews'
import { receivedReviewsUrlQuery } from '../utils/received-reviews'

export function useReceivedReviewsFilters(pathname: ReceivedReviewsEditorPathname) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const state: ReceivedReviewsUrlState = receivedReviewsFiltersSchema.parse({
    filter: searchParams.get(RECEIVED_REVIEWS_FILTER_PARAM) ?? undefined,
    page: searchParams.get('reviewsPage') ?? undefined,
  })

  function update(next: ReceivedReviewsUrlState) {
    router.replace(
      { pathname, query: receivedReviewsUrlQuery(searchParams, next) },
      { scroll: false },
    )
  }

  return {
    ...state,
    setFilter: (filter: ReceivedReviewsUrlState['filter']) => update({ filter, page: 1 }),
    setPage: (page: number) => update({ ...state, page }),
  }
}
