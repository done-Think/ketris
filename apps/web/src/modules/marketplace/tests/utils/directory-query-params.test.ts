import { describe, expect, it } from 'vitest'

import { toDirectoryQueryParams } from '../../utils/directory-query-params'

describe('toDirectoryQueryParams', () => {
  it('sends only the page when there is no search, the default order and no rating filter', () => {
    expect(toDirectoryQueryParams({ page: 1, pageSize: 12, sort: 'recent' })).toEqual({
      page: 1,
      pageSize: 12,
    })
  })

  it('sends the search, a chosen order and the minimum rating', () => {
    expect(
      toDirectoryQueryParams({ q: 'centro', page: 2, pageSize: 12, sort: 'rating', minRating: 4 }),
    ).toEqual({ q: 'centro', page: 2, pageSize: 12, sort: 'rating', minRating: 4 })
  })
})
