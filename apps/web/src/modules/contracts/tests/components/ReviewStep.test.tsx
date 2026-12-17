import { render, screen } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import * as intl from 'next-intl'
import { afterEach, expect, it, vi } from 'vitest'
import { ReviewStep } from '../../components/contract-step-fields/ReviewStep'
import { contractEditValues } from '../../utils/contract-edit-values'
import type { CreateContractFormValues } from '../../types/contract'
import { apiContractFixture } from '../fixtures/contract'

afterEach(() => vi.restoreAllMocks())
function Review({ values = {} }: { values?: Partial<CreateContractFormValues> }) {
  const { control } = useForm<CreateContractFormValues>({
    defaultValues: { ...contractEditValues(apiContractFixture(), 'pt-BR'), ...values },
  })
  return <ReviewStep control={control} />
}

it('formats the calendar dates and cents in the review according to the interface locale', () => {
  const formatter = intl.createFormatter({ locale: 'en-US', timeZone: 'America/Sao_Paulo' })
  vi.spyOn(intl, 'useFormatter').mockReturnValue(formatter)
  render(<Review />)
  expect(
    screen.getByText(
      formatter.dateTime(new Date('2031-01-01T00:00:00Z'), { dateStyle: 'short', timeZone: 'UTC' }),
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      formatter.dateTime(new Date('2032-01-01T00:00:00Z'), { dateStyle: 'short', timeZone: 'UTC' }),
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByText(formatter.number(2450.75, { style: 'currency', currency: 'BRL' })),
  ).toBeInTheDocument()
})

it('mostra as taxas de atraso digitadas e o padrão da conta quando ficam vazias', () => {
  render(<Review values={{ lateFeeRate: '2,5', monthlyInterestRate: '' }} />)

  expect(screen.getByText('Multa por atraso').nextSibling).toHaveTextContent('2,5%')
  expect(screen.getByText('Juros ao mês').nextSibling).toHaveTextContent('Padrão da conta')
})
