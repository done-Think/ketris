import { describe, expect, it } from 'vitest'

import {
  averagesBeforeChange,
  hasLowRatingStreak,
  startsLowRatingStreak,
  trailingLowRatings,
} from '../../domain/maintenance-low-rating-policy'

const trail = (...averages: number[]) =>
  averages.map((average, index) => ({ reviewId: `r${index + 1}`, average }))

describe('trailingLowRatings', () => {
  it('conta as notas até 2,0 no fim da sequência e para na primeira acima', () => {
    expect(trailingLowRatings([])).toBe(0)
    expect(trailingLowRatings([2])).toBe(1)
    expect(trailingLowRatings([5, 2, 1.5])).toBe(2)
    expect(trailingLowRatings([1, 1, 1])).toBe(3)
    expect(trailingLowRatings([1, 1, 4])).toBe(0)
  })

  it('trata 2,0 como nota baixa e 2,1 como nota boa', () => {
    expect(hasLowRatingStreak([2, 2])).toBe(true)
    expect(hasLowRatingStreak([2, 2.1])).toBe(false)
    expect(hasLowRatingStreak([2.1, 2])).toBe(false)
  })
})

describe('averagesBeforeChange', () => {
  it('tira a avaliação nova e devolve a nota antiga da editada', () => {
    expect(averagesBeforeChange(trail(4, 2, 1), { reviewId: 'r3', previousAverage: null })).toEqual(
      [4, 2],
    )
    expect(averagesBeforeChange(trail(4, 2, 1), { reviewId: 'r2', previousAverage: 5 })).toEqual([
      4, 5, 1,
    ])
  })
})

describe('startsLowRatingStreak', () => {
  it('avisa quando a segunda nota baixa seguida chega', () => {
    expect(startsLowRatingStreak(trail(5, 2, 1), { reviewId: 'r3', previousAverage: null })).toBe(
      true,
    )
  })

  it('não avisa na primeira nota baixa nem na terceira seguida', () => {
    expect(startsLowRatingStreak(trail(5, 1), { reviewId: 'r2', previousAverage: null })).toBe(
      false,
    )
    expect(
      startsLowRatingStreak(trail(5, 2, 1, 1), { reviewId: 'r4', previousAverage: null }),
    ).toBe(false)
  })

  it('avisa de novo depois que uma nota boa quebrou a sequência', () => {
    expect(
      startsLowRatingStreak(trail(1, 1, 4, 2, 2), { reviewId: 'r5', previousAverage: null }),
    ).toBe(true)
  })

  it('avisa quando a edição cria a sequência e não quando a desfaz ou não muda nada', () => {
    expect(startsLowRatingStreak(trail(1, 2), { reviewId: 'r2', previousAverage: 4 })).toBe(true)
    expect(startsLowRatingStreak(trail(1, 4), { reviewId: 'r2', previousAverage: 2 })).toBe(false)
    expect(startsLowRatingStreak(trail(1, 2), { reviewId: 'r2', previousAverage: 2 })).toBe(false)
  })

  it('não avisa por avaliação que não está na sequência publicada', () => {
    expect(startsLowRatingStreak(trail(1, 1), { reviewId: 'hidden', previousAverage: null })).toBe(
      false,
    )
  })
})
