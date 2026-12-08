import { describe, expect, it } from 'vitest'

import { formatLocalizedMoney, parseLocalizedMoney } from '../../utils/localized-money'
import { calculateMonthlyTotal } from '../../utils/plan-pricing'

describe('parseLocalizedMoney', () => {
  it('lê valores com centavos no formato de cada idioma', () => {
    expect(parseLocalizedMoney('49,99', 'pt-BR')).toBe(49.99)
    expect(parseLocalizedMoney('1.234,5', 'pt-BR')).toBe(1234.5)
    expect(parseLocalizedMoney('1,234.56', 'en-US')).toBe(1234.56)
    expect(parseLocalizedMoney(' 100 ', 'pt-BR')).toBe(100)
    expect(parseLocalizedMoney('49,99', 'es-ES')).toBe(49.99)
    expect(parseLocalizedMoney('1499,00', 'es-ES')).toBe(1499)
    expect(parseLocalizedMoney('12.345,67', 'es-ES')).toBe(12345.67)
  })

  it('lê de volta o valor que formatLocalizedMoney mostrou no campo', () => {
    for (const locale of ['pt-BR', 'en-US', 'es-ES']) {
      for (const amount of [9.99, 49.99, 1499, 12345.67]) {
        expect(parseLocalizedMoney(formatLocalizedMoney(amount, locale), locale)).toBe(amount)
      }
    }
  })

  it('lê os centavos digitados com o separador do outro idioma', () => {
    expect(parseLocalizedMoney('49.99', 'pt-BR')).toBe(49.99)
    expect(parseLocalizedMoney('49.9', 'es-ES')).toBe(49.9)
    expect(parseLocalizedMoney('49,99', 'en-US')).toBe(49.99)
    expect(parseLocalizedMoney('1.234', 'pt-BR')).toBe(1234)
    expect(parseLocalizedMoney('1,234', 'en-US')).toBe(1234)
  })

  it('recusa texto, negativos e mais de duas casas decimais', () => {
    expect(parseLocalizedMoney('', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('abc', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('-5', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('9,999', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('1,2,3', 'pt-BR')).toBeNull()
    expect(parseLocalizedMoney('12.34.567', 'pt-BR')).toBeNull()
  })

  it('formata com duas casas para edição', () => {
    expect(formatLocalizedMoney(49.9, 'pt-BR')).toBe('49,90')
    expect(formatLocalizedMoney(1234.5, 'en-US')).toBe('1,234.50')
  })
})

describe('calculateMonthlyTotal', () => {
  it('soma o preço base e cada unidade acima do limite, em centavos', () => {
    expect(calculateMonthlyTotal(99.99, 10, 9.99, 10)).toBe(99.99)
    expect(calculateMonthlyTotal(99.99, 10, 9.99, 12)).toBe(119.97)
    expect(calculateMonthlyTotal(199.99, 10, 19.99, 13)).toBe(259.96)
  })
})
