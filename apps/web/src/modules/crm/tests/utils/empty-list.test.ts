import { describe, expect, it } from 'vitest'

import { isFirstUseEmptyList } from '../../utils/empty-list'

describe('isFirstUseEmptyList', () => {
  it('is true only for an empty list without search or filter', () => {
    expect(isFirstUseEmptyList(true, '', 'ALL')).toBe(true)
    expect(isFirstUseEmptyList(true, '   ', 'ALL')).toBe(true)
  })

  it('is false when the list has rows, a search or a filter', () => {
    expect(isFirstUseEmptyList(false, '', 'ALL')).toBe(false)
    expect(isFirstUseEmptyList(true, 'Ana', 'ALL')).toBe(false)
    expect(isFirstUseEmptyList(true, '', 'OWNER')).toBe(false)
  })
})
