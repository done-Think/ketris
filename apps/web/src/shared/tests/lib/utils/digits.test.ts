import { describe, expect, it } from 'vitest'

import { digitsOnly } from '../../../lib/utils/digits'

describe('digitsOnly', () => {
  it('keeps only the digits of a formatted value', () => {
    expect(digitsOnly('111.444.777-35')).toBe('11144477735')
    expect(digitsOnly(' 111 444 777 35 ')).toBe('11144477735')
    expect(digitsOnly('(35) 99999-9999')).toBe('35999999999')
    expect(digitsOnly('37.540-000')).toBe('37540000')
  })

  it('returns an empty string when there are no digits', () => {
    expect(digitsOnly('')).toBe('')
    expect(digitsOnly('abc-')).toBe('')
  })
})
