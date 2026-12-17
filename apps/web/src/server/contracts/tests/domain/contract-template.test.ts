import { describe, expect, it } from 'vitest'
import { buildContractTemplate } from '../../domain/contract-template'
import { ContractTemplateIncompleteError } from '../../domain/errors'
import { contractFixture, contractParty } from '../fixtures/contract'

const text = (
  contract = contractFixture(),
  accountRates: Parameters<typeof buildContractTemplate>[1] = null,
) => {
  const document = buildContractTemplate(contract, accountRates)
  return [
    document.title,
    ...document.intro,
    ...document.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
  ].join('\n')
}

describe('buildContractTemplate', () => {
  it('fills every registered field in the standard text', () => {
    const output = text()
    for (const value of [
      'Apartamento',
      'Rua do contrato',
      'R$',
      '2.450,75',
      'dia 5',
      'IPCA',
      'caução em dinheiro',
      '529.982.247-25',
      'person@example.test',
      '987.654.321-00',
    ])
      expect(output).toContain(value)
    expect(output).not.toMatch(/undefined|null|\{\{|\[\s*\]/)
  })

  it('uses the title and purpose of each contract type', () => {
    expect(buildContractTemplate(contractFixture({ type: 'COMMERCIAL' })).title).toMatch(
      /comercial/i,
    )
    expect(text(contractFixture({ type: 'SEASONAL' }))).toContain('temporada')
    expect(text(contractFixture({ type: 'RESIDENTIAL' }))).toContain('moradia')
  })

  it('adds the guarantor and the additional conditions when registered', () => {
    const contract = contractFixture({
      guaranteeType: 'GUARANTOR',
      notes: 'Animais de pequeno porte permitidos.',
      parties: [
        ...contractFixture().parties,
        contractParty({ id: 'g', role: 'GUARANTOR', name: 'Fiadora Silva' }),
      ],
    })
    const document = buildContractTemplate(contract)
    expect(text(contract)).toContain('Fiadora Silva')
    expect(text(contract)).toContain('Animais de pequeno porte')
    expect(document.signatures.map((signature) => signature.role)).toEqual([
      'landlord',
      'renter',
      'guarantor',
    ])
  })

  it('states the late payment fee and interest when the contract has them', () => {
    expect(text(contractFixture({ lateFeeRate: 2.5, monthlyInterestRate: 1 }))).toContain(
      'multa de 2,5% sobre o valor devido e juros de 1% ao mês',
    )
  })

  it('uses the account rates for what the contract leaves to the account', () => {
    const accountRates = { lateFeeRate: 2, monthlyInterestRate: 0.5 }
    expect(
      text(contractFixture({ lateFeeRate: null, monthlyInterestRate: 1 }), accountRates),
    ).toContain('multa de 2% sobre o valor devido e juros de 1% ao mês')
    expect(
      text(contractFixture({ lateFeeRate: null, monthlyInterestRate: null }), accountRates),
    ).toContain('multa de 2% sobre o valor devido e juros de 0,5% ao mês')
  })

  it('states a rate the contract has even when the account has none', () => {
    expect(text(contractFixture({ lateFeeRate: 2, monthlyInterestRate: null }))).toContain(
      'multa de 2% sobre o valor devido e juros de 0% ao mês',
    )
  })

  it.each([
    [null, null, null],
    [0, 0, { lateFeeRate: 2, monthlyInterestRate: 1 }],
    [null, null, { lateFeeRate: 0, monthlyInterestRate: 0 }],
  ])(
    'leaves the late payment clause out for fee %s and interest %s with account rates %o',
    (fee, interest, accountRates) => {
      expect(
        text(contractFixture({ lateFeeRate: fee, monthlyInterestRate: interest }), accountRates),
      ).not.toContain('Em caso de atraso')
    },
  )

  it('refuses to render with a blank field and names what is missing', () => {
    const contract = contractFixture({
      property: { title: 'Apartamento', address: '  ' },
      guaranteeType: 'GUARANTOR',
    })
    try {
      buildContractTemplate(contract)
      throw new Error('expected failure')
    } catch (error) {
      expect(error).toBeInstanceOf(ContractTemplateIncompleteError)
      expect((error as ContractTemplateIncompleteError).missing).toEqual([
        'endereço do imóvel',
        'fiador',
      ])
    }
  })
})
