'use client'

import { useSearchParams } from 'next/navigation'

import { DEFAULT_DIRECTORY_SORT } from '@shared/contracts/marketplace/directory'

import { useRouter } from '@/i18n/navigation'

import { directoryRatingFiltersSchema } from '../schemas/directory-rating-filters-schema'
import type { DirectoryRatingFilters } from '../types/review-rating'

export function useDirectoryRatingFilters(pathname: '/agencies' | '/brokers') {
  const router = useRouter()
  const searchParams = useSearchParams()
  const filters: DirectoryRatingFilters = directoryRatingFiltersSchema.parse({
    sort: searchParams.get('sort') ?? undefined,
    minRating: searchParams.get('minRating'),
  })

  function setFilters(changes: Partial<DirectoryRatingFilters>) {
    const next = { ...filters, ...changes }
    router.replace(
      {
        pathname,
        query: {
          ...(next.sort === DEFAULT_DIRECTORY_SORT ? {} : { sort: next.sort }),
          ...(next.minRating === null ? {} : { minRating: String(next.minRating) }),
        },
      },
      { scroll: false },
    )
  }

  return { filters, setFilters }
}
