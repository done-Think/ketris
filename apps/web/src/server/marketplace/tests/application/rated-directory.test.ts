import { describe, expect, it, vi } from 'vitest'

import { listRatedDirectory } from '../../application/rated-directory'
import type { DirectoryEntryKey } from '../../types/directory'
import type { RatedDirectorySource } from '../../types/public-ratings'
import { createPublicRatings } from '../fixtures/public-ratings'

interface Item {
  id: string
  name: string
}

const key = (id: string, day: number): DirectoryEntryKey => ({
  id,
  tenantId: `tenant-${id}`,
  publishedAt: new Date(`2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`),
})

function createSource(): RatedDirectorySource<Item> {
  return {
    listPublished: vi.fn().mockResolvedValue({
      items: [{ id: 'a', name: 'A' }],
      totalCount: 1,
      page: 1,
      pageSize: 2,
    }),
    listPublishedKeys: vi.fn().mockResolvedValue([key('a', 1), key('b', 2), key('c', 3)]),
    findPublishedByIds: vi.fn(async (ids: string[]) => ids.map((id) => ({ id, name: id }))),
  }
}

const refOf = (item: Item) => ({ id: item.id, tenantId: `tenant-${item.id}` })
const ratings = {
  a: { average: 4.1, count: 3 },
  b: { average: 4.8, count: 5 },
  c: null,
}

describe('listRatedDirectory', () => {
  it('na ordem padrão usa a consulta paginada de sempre e só junta a nota de cada item', async () => {
    const source = createSource()
    const publicRatings = createPublicRatings(ratings)

    const page = await listRatedDirectory(
      { page: 1, pageSize: 2 },
      'AGENCY',
      source,
      publicRatings,
      refOf,
    )

    expect(source.listPublishedKeys).not.toHaveBeenCalled()
    expect(publicRatings.ratingsOf).toHaveBeenCalledWith('AGENCY', [
      { id: 'a', tenantId: 'tenant-a' },
    ])
    expect(page.items).toEqual([{ id: 'a', name: 'A', rating: ratings.a }])
  })

  it('pela nota ordena todos antes de paginar e busca só os da página pedida', async () => {
    const source = createSource()

    const first = await listRatedDirectory(
      { page: 1, pageSize: 2, sort: 'rating', q: 'centro' },
      'BROKER',
      source,
      createPublicRatings(ratings),
      refOf,
    )
    const second = await listRatedDirectory(
      { page: 2, pageSize: 2, sort: 'rating' },
      'BROKER',
      source,
      createPublicRatings(ratings),
      refOf,
    )

    expect(source.listPublishedKeys).toHaveBeenCalledWith('centro')
    expect(first).toEqual({
      items: [
        { id: 'b', name: 'b', rating: ratings.b },
        { id: 'a', name: 'a', rating: ratings.a },
      ],
      totalCount: 3,
      page: 1,
      pageSize: 2,
    })
    expect(second.items).toEqual([{ id: 'c', name: 'c', rating: null }])
  })

  it('o filtro de nota mínima muda o total', async () => {
    const page = await listRatedDirectory(
      { page: 1, pageSize: 2, minRating: 4.5 },
      'AGENCY',
      createSource(),
      createPublicRatings(ratings),
      refOf,
    )

    expect(page.totalCount).toBe(1)
    expect(page.items.map(({ id }) => id)).toEqual(['b'])
  })
})
