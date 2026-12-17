import { renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'

import { useContractPresentation } from '../../hooks/use-contract-presentation'

it('mostra as taxas de atraso do contrato ou o padrão da conta quando não tem taxa própria', () => {
  const { result } = renderHook(() => useContractPresentation())

  expect(result.current.lateFeeRate(2.5)).toBe('2,5%')
  expect(result.current.lateFeeRate(0)).toBe('0%')
  expect(result.current.monthlyInterestRate(0.33)).toBe('0,33% ao mês')
  expect(result.current.lateFeeRate(null)).toBe('Padrão da conta')
  expect(result.current.monthlyInterestRate(null)).toBe('Padrão da conta')
})
