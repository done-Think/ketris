import { createFormatter } from 'next-intl'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getReviewChipStyles } from '@shared/styles/review-chip.styles'
import { brand, supportColor } from '@shared/theme/tokens'
import { formatReviewAge, reviewPageCount } from '@shared/utils/review-list'

afterEach(() => {
  vi.useRealTimers()
})

describe('review list helpers', () => {
  it('tells how long ago a review arrived', () => {
    vi.setSystemTime(new Date('2026-12-23T15:00:00.000Z'))
    const formatter = createFormatter({ locale: 'pt-BR', timeZone: 'America/Sao_Paulo' })

    expect(formatReviewAge(formatter, '2026-12-20T15:00:00.000Z')).toBe('há 3 dias')
    expect(formatReviewAge(formatter, '2026-12-23T13:00:00.000Z')).toBe('há 2 horas')
  })

  it('counts at least one page', () => {
    expect(reviewPageCount(0, 10)).toBe(1)
    expect(reviewPageCount(10, 10)).toBe(1)
    expect(reviewPageCount(21, 10)).toBe(3)
  })

  it('paints the error chip with the semantic error colors of the design system', () => {
    expect(getReviewChipStyles('error')).toMatchObject({
      bgcolor: supportColor.errorSoft,
      color: brand.semantic.error,
    })
  })
})
