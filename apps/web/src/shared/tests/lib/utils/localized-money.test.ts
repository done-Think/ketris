import { describe, expect, it } from 'vitest'

import { formatLocalizedMoney, parseLocalizedMoney } from '@shared/lib/utils/localized-money'

describe('parseLocalizedMoney', () => {
  it('reads values with cents in the format of each language', () => {
    expect(parseLocalizedMoney('49,99', 'pt-BR')).toBe(49.99)
    expect(parseLocalizedMoney('1.234,5', 'pt-BR')).toBe(1234.5)
    expect(parseLocalizedMoney('1,234.56', 'en-US')).toBe(1234.56)
    expect(parseLocalizedMoney(' 100 ', 'pt-BR')).toBe(100)
    expect(parseLocalizedMoney('49,99', 'es-ES')).toBe(49.99)
    expect(parseLocalizedMoney('1499,00', 'es-ES')).toBe(1499)
    expect(parseLocalizedMoney('12.345,67', 'es-ES')).toBe(12345.67)
  })

  it('reads back the value that formatLocalizedMoney showed in the field', () => {
    for (const locale of ['pt-BR', 'en-US', 'es-ES']) {
      for (const amount of [9.99, 49.99, 1499, 12345.67]) {
        expect(parseLocalizedMoney(formatLocalizedMoney(amount, locale), locale)).toBe(amount)
      }
    }
  })

  it('reads cents typed with the decimal separator of the other language', () => {
    expect(parseLocalizedMoney('49.99', 'pt-BR')).toBe(49.99)
    expect(parseLocalizedMoney('49.9', 'es-ES')).toBe(49.9)
    expect(parseLocalizedMoney('49,99', 'en-US')).toBe(49.99)
    expect(parseLocalizedMoney('1.234', 'pt-BR')).toBe(1234)
    expect(parseLocalizedMoney('1,234', 'en-US')).toBe(1234)
  })

  it('rejects text, negative values and more than two decimal places', () => {
    expect(parseLocalizedMoney('', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('abc', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('-5', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('9,999', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('1,2,3', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('12.34.567', 'pt-BR')).toBeNull()
  })

  it('formats with two decimal places for editing', () => {
    expect(formatLocalizedMoney(49.9, 'pt-BR')).toBe('49,90')
    expect(formatLocalizedMoney(1234.5, 'en-US')).toBe('1,234.50')
  })
})
