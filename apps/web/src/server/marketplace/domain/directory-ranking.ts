import type { DirectorySort } from '@shared/contracts/marketplace/directory'

import type { DirectoryEntryKey, PublicRating } from '../types/directory'

function byRecent(first: DirectoryEntryKey, second: DirectoryEntryKey): number {
  const published = (second.publishedAt?.getTime() ?? 0) - (first.publishedAt?.getTime() ?? 0)
  return published !== 0 ? published : first.id.localeCompare(second.id)
}

export function needsRatingRanking(sort: DirectorySort | undefined, minRating?: number): boolean {
  return (sort !== undefined && sort !== 'recent') || minRating !== undefined
}

export function rankDirectoryEntries(
  entries: readonly DirectoryEntryKey[],
  ratings: ReadonlyMap<string, PublicRating | null>,
  sort: DirectorySort,
  minRating?: number,
): DirectoryEntryKey[] {
  const ratingOf = (entry: DirectoryEntryKey) => ratings.get(entry.id) ?? null
  const kept =
    minRating === undefined
      ? [...entries]
      : entries.filter((entry) => (ratingOf(entry)?.average ?? 0) >= minRating)
  if (sort === 'recent') return kept.sort(byRecent)

  return kept.sort((first, second) => {
    const a = ratingOf(first)
    const b = ratingOf(second)
    if (a && !b) return -1
    if (!a && b) return 1
    if (a && b) {
      const primary = sort === 'rating' ? b.average - a.average : b.count - a.count
      if (primary !== 0) return primary
      const secondary = sort === 'rating' ? b.count - a.count : b.average - a.average
      if (secondary !== 0) return secondary
    }
    return byRecent(first, second)
  })
}
