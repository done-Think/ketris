import { describe, expect, expectTypeOf, it } from 'vitest'

import { mapRecordValues, resolveRecordValues } from '@shared/lib/utils/record'

describe('record helpers', () => {
  it('maps every value and keeps the keys', () => {
    const counts = mapRecordValues({ open: 2, closed: 3 }, (value, key) => `${key}:${value * 10}`)

    expect(counts).toEqual({ open: 'open:20', closed: 'closed:30' })
    expectTypeOf(counts).toEqualTypeOf<Record<'open' | 'closed', string>>()
  })

  it('resolves every promise under its own key', async () => {
    const resolved = await resolveRecordValues({
      slow: new Promise<number>((resolve) => setTimeout(() => resolve(1), 5)),
      fast: Promise.resolve(2),
    })

    expect(resolved).toEqual({ slow: 1, fast: 2 })
    expectTypeOf(resolved).toEqualTypeOf<Record<'slow' | 'fast', number>>()
  })
})
