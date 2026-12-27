import { DEFAULT_DIRECTORY_SORT } from '@shared/contracts/marketplace/directory'

import { needsRatingRanking, rankDirectoryEntries } from '../domain/directory-ranking'
import type { DirectoryQuery, DirectoryRatingSubject } from '../types/directory'
import type {
  RatedDirectoryPage,
  RatedDirectorySource,
  RatedSubjectRef,
} from '../types/public-ratings'
import type { PublicRatings } from './ports/public-ratings.port'

export async function listRatedDirectory<TItem>(
  query: DirectoryQuery,
  subjectType: DirectoryRatingSubject,
  source: RatedDirectorySource<TItem>,
  ratings: PublicRatings,
  refOf: (item: TItem) => RatedSubjectRef,
): Promise<RatedDirectoryPage<TItem>> {
  const { page, pageSize } = query

  if (!needsRatingRanking(query.sort, query.minRating)) {
    const result = await source.listPublished(query)
    const byId = await ratings.ratingsOf(subjectType, result.items.map(refOf))
    return {
      ...result,
      items: result.items.map((item) => ({ ...item, rating: byId.get(refOf(item).id) ?? null })),
    }
  }

  const keys = await source.listPublishedKeys(query.q)
  const byId = await ratings.ratingsOf(subjectType, keys)
  const ranked = rankDirectoryEntries(
    keys,
    byId,
    query.sort ?? DEFAULT_DIRECTORY_SORT,
    query.minRating,
  )
  const pageKeys = ranked.slice((page - 1) * pageSize, page * pageSize)
  const items = await source.findPublishedByIds(pageKeys.map(({ id }) => id))

  return {
    items: items.map((item) => ({ ...item, rating: byId.get(refOf(item).id) ?? null })),
    totalCount: ranked.length,
    page,
    pageSize,
  }
}
