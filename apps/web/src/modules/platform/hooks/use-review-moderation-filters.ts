'use client'

import { useSearchParams } from 'next/navigation'

import { useRouter } from '@/i18n/navigation'

import { reviewModerationFiltersSchema } from '../schemas/review-moderation-filters-schema'
import type { ReviewModerationTab, ReviewModerationUrlState } from '../types/review-moderation'

export function useReviewModerationFilters() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const state: ReviewModerationUrlState = reviewModerationFiltersSchema.parse({
    tab: searchParams.get('status') ?? undefined,
    page: searchParams.get('page') ?? undefined,
  })

  function update(next: ReviewModerationUrlState) {
    router.replace(
      {
        pathname: '/platform/reviews',
        query: {
          ...(next.tab === 'pending' ? {} : { status: next.tab }),
          ...(next.page > 1 ? { page: String(next.page) } : {}),
        },
      },
      { scroll: false },
    )
  }

  return {
    ...state,
    setTab: (tab: ReviewModerationTab) => update({ tab, page: 1 }),
    setPage: (page: number) => update({ ...state, page }),
  }
}
