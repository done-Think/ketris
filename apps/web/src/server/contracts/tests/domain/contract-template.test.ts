import { describe, expect, it } from 'vitest'
import { buildContractTemplate } from '../../domain/contract-template'
import { ContractTemplateIncompleteError } from '../../domain/errors'
import { contractFixture, contractParty } from '../fixtures/contract'

const text = (contract = contractFixture()) => {
  const document = buildContractTemplate(contract)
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
