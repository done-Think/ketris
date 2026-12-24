import { describe, expect, it } from 'vitest'

import { needsRatingRanking, rankDirectoryEntries } from '../../domain/directory-ranking'
import type { DirectoryEntryKey, PublicRating } from '../../types/directory'

const entry = (id: string, publishedAt: string | null): DirectoryEntryKey => ({
  id,
  tenantId: id,
  publishedAt: publishedAt ? new Date(publishedAt) : null,
})

const entries = [
  entry('a', '2026-12-01T10:00:00.000Z'),
  entry('b', '2026-12-05T10:00:00.000Z'),
  entry('c', '2026-12-03T10:00:00.000Z'),
  entry('d', '2026-12-04T10:00:00.000Z'),
  entry('e', null),
]

const ratings = new Map<string, PublicRating | null>([
  ['a', { average: 4.7, count: 3 }],
  ['b', null],
  ['c', { average: 4.7, count: 23 }],
  ['d', { average: 3.9, count: 40 }],
])

const ids = (ranked: DirectoryEntryKey[]) => ranked.map(({ id }) => id)

describe('needsRatingRanking', () => {
  it('só ordena pela nota quando a pessoa pede outra ordem ou o filtro de nota', () => {
    expect(needsRatingRanking(undefined)).toBe(false)
    expect(needsRatingRanking('recent')).toBe(false)
    expect(needsRatingRanking('rating')).toBe(true)
    expect(needsRatingRanking('reviews')).toBe(true)
    expect(needsRatingRanking('recent', 4)).toBe(true)
  })
})

describe('rankDirectoryEntries', () => {
  it('melhor nota primeiro; empate pela quantidade; sem nota no fim, pelos mais recentes', () => {
    expect(ids(rankDirectoryEntries(entries, ratings, 'rating'))).toEqual(['c', 'a', 'd', 'b', 'e'])
  })

  it('mais avaliadas primeiro; empate pela nota', () => {
    const tied = new Map(ratings).set('a', { average: 4.9, count: 23 })

    expect(ids(rankDirectoryEntries(entries, tied, 'reviews'))).toEqual(['d', 'a', 'c', 'b', 'e'])
  })

  it('mais recentes mantém a ordem de publicação, com o id como desempate fixo', () => {
    const twins = [entry('y', '2026-12-01T10:00:00.000Z'), entry('x', '2026-12-01T10:00:00.000Z')]

    expect(ids(rankDirectoryEntries(entries, ratings, 'recent'))).toEqual(['b', 'd', 'c', 'a', 'e'])
    expect(ids(rankDirectoryEntries(twins, new Map(), 'recent'))).toEqual(['x', 'y'])
  })

  it('o filtro de 4 estrelas deixa de fora quem tem menos e quem não tem nota', () => {
    expect(ids(rankDirectoryEntries(entries, ratings, 'recent', 4))).toEqual(['c', 'a'])
  })
})
