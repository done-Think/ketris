import { describe, expect, it } from 'vitest'

import { publicReviewRating, rateReviews } from '@server/reviews/domain/review-rating'

describe('rateReviews', () => {
  it('não tem nota sem avaliação', () => {
    expect(rateReviews([])).toEqual({ average: null, count: 0 })
    expect(rateReviews([[]])).toEqual({ average: null, count: 0 })
  })

  it('faz a média dos critérios de cada avaliação e depois a média das avaliações', () => {
    expect(rateReviews([[5, 4, 3]])).toEqual({ average: 4, count: 1 })
    expect(
      rateReviews([
        [4, 4, 5],
        [4, 4],
      ]),
    ).toEqual({ average: 4.2, count: 2 })
  })

  it('arredonda para cima a partir do meio, com 1 casa', () => {
    expect(
      rateReviews([
        [5, 5, 5],
        [3, 4],
      ]),
    ).toEqual({ average: 4.3, count: 2 })
  })

  it('arredonda 1,35 para 1,4 com conta exata, sem erro de ponto flutuante', () => {
    expect(
      rateReviews([
        [1, 1, 1, 1, 1],
        [1, 1, 1, 2],
        [1, 2, 2, 2, 2],
      ]),
    ).toEqual({ average: 1.4, count: 3 })
  })
})

describe('publicReviewRating', () => {
  it('só mostra a nota pública a partir de 3 avaliações', () => {
    expect(publicReviewRating({ average: 4.5, count: 2 })).toBeNull()
    expect(publicReviewRating({ average: 4.5, count: 3 })).toEqual({ average: 4.5, count: 3 })
  })
})
