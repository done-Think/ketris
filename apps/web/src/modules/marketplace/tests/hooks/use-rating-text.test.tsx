import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useRatingText } from '../../hooks/use-rating-text'

describe('useRatingText', () => {
  it('shows the average with a comma and the number of reviews', () => {
    const { result } = renderHook(() => useRatingText())

    expect(result.current({ average: 4.75, count: 12 })).toBe('4,8 (12)')
  })

  it('says there is no rating yet, in the long or the short form', () => {
    const { result } = renderHook(() => useRatingText())

    expect(result.current(null)).toBe('Sem nota ainda')
    expect(result.current(null, 'noRatingShort')).toBe('Sem nota')
  })
})
