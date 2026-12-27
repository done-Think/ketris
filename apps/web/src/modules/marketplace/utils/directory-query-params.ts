import { DEFAULT_DIRECTORY_SORT } from '@shared/contracts/marketplace/directory'

import type { DirectoryQuery } from '../types/directory'

export function toDirectoryQueryParams(query: DirectoryQuery) {
  return {
    ...(query.q ? { q: query.q } : {}),
    page: query.page,
    pageSize: query.pageSize,
    ...(query.sort && query.sort !== DEFAULT_DIRECTORY_SORT ? { sort: query.sort } : {}),
    ...(query.minRating ? { minRating: query.minRating } : {}),
  }
}
