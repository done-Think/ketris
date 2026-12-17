import { createFormatter } from 'next-intl'
import { formats } from '@/i18n/formats'
import { expect, it } from 'vitest'
import { mapContractFromApi, buildCreateContractPayload } from '../../utils/contract-adapter'
import { contractEditValues, buildEditContractPayload } from '../../utils/contract-edit-values'
import { apiContractFixture } from '../fixtures/contract'

it.each(['pt-BR', 'en-US', 'es-ES'] as const)(
  'shows BRL amounts and calendar dates for %s without shifting the day',
  (locale) => {
    const formatter = createFormatter({ locale, timeZone: 'America/Sao_Paulo' })
    const contract = apiContractFixture()
    const display = mapContractFromApi(contract, {
      date: (value) => formatter.dateTime(new Date(value), { dateStyle: 'short', timeZone: 'UTC' }),
      money: (value) => formatter.number(value, { style: 'currency', currency: 'BRL' }),
      guarantee: (value) => value,
      adjustment: (value) => value,
      paymentDay: (value) => String(value),
      lateFeeRate: (value) => String(value),
      monthlyInterestRate: (value) => String(value),
    })
    expect(display.amount).toBe(formatter.number(2450.75, { style: 'currency', currency: 'BRL' }))
    expect(display.startDate).toBe(
      formatter.dateTime(new Date('2031-01-01T00:00:00Z'), { dateStyle: 'short', timeZone: 'UTC' }),
    )
    expect(display.property).toBe('Apartamento')
  },
)

it('keeps cents, parties and dates when preparing an edit and does not send the origin or property', () => {
  const contract = apiContractFixture()
  const values = contractEditValues(contract, 'pt-BR')
  const create = buildCreateContractPayload(values)
  const edit = buildEditContractPayload(values)
  expect(create).toMatchObject({
    opportunityId: contract.opportunityId,
    amount: 2450.75,
    startDate: '2031-01-01',
    endDate: '2032-01-01',
  })
  expect(edit).toMatchObject({
    amount: 2450.75,
    owner: { cpf: contract.parties[0].cpf },
    tenant: { cpf: contract.parties[1].cpf },
  })
  expect(edit).not.toHaveProperty('opportunityId')
  expect(edit).not.toHaveProperty('propertyId')
  expect(edit.guarantor).toBeNull()
})

it.each([{ contractType: 'RURAL' }, { guaranteeType: 'UNKNOWN' }, { adjustmentIndex: 'SELIC' }])(
  'does not build the payload with an option outside the API values: %o',
  (invalid) => {
    const values = { ...contractEditValues(apiContractFixture(), 'pt-BR'), ...invalid }
    expect(() => buildCreateContractPayload(values)).toThrow()
  },
)

it('deixa a taxa vazia fora da criação para o contrato copiar o padrão da conta', () => {
  const values = {
    ...contractEditValues(apiContractFixture(), 'pt-BR'),
    lateFeeRate: '',
    monthlyInterestRate: '0,5',
  }

  const create = buildCreateContractPayload(values)

  expect(create.lateFeeRate).toBeUndefined()
  expect(create.monthlyInterestRate).toBe(0.5)
})

it('na edição, a taxa apagada volta a seguir o padrão da conta', () => {
  const contract = apiContractFixture({ lateFeeRate: 2.5, monthlyInterestRate: 1 })
  const values = contractEditValues(contract, 'pt-BR')

  expect(values).toMatchObject({ lateFeeRate: '2,5', monthlyInterestRate: '1' })
  expect(buildEditContractPayload({ ...values, lateFeeRate: '' })).toMatchObject({
    lateFeeRate: null,
    monthlyInterestRate: 1,
  })
})

it.each([
  ['pt-BR', '2,5%'],
  ['en-US', '2.5%'],
  ['es-ES', '2,5\u00a0%'],
] as const)('mostra as taxas próprias do contrato conforme %s', (locale, expected) => {
  const formatter = createFormatter({ locale, timeZone: 'America/Sao_Paulo' })
  const percent = (value: number | null) =>
    value === null ? 'padrão' : formatter.number(value / 100, formats.number.percentage)
  const display = mapContractFromApi(
    apiContractFixture({ lateFeeRate: 2.5, monthlyInterestRate: null }),
    {
      date: (value) => value,
      money: (value) => String(value),
      guarantee: (value) => value,
      adjustment: (value) => value,
      paymentDay: (value) => String(value),
      lateFeeRate: percent,
      monthlyInterestRate: percent,
    },
  )

  expect(display.lateFeeRate).toBe(expected)
  expect(display.monthlyInterestRate).toBe('padrão')
})
