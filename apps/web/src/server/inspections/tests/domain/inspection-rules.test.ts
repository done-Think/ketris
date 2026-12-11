import { describe, expect, it } from 'vitest'
import {
  assertContractInspectable,
  assertInspectionCompletable,
  compareInspections,
  pendingAcknowledgementRoles,
} from '../../domain/inspection-rules'
import type { Inspection, InspectionItem } from '../../types/inspection'

function item(
  partial: Partial<InspectionItem> & Pick<InspectionItem, 'room' | 'name'>,
): InspectionItem {
  return { id: partial.name, condition: 'GOOD', notes: null, position: 0, photos: [], ...partial }
}

function inspection(items: InspectionItem[], partial: Partial<Inspection> = {}): Inspection {
  return {
    id: 'i1',
    tenantId: 't1',
    contractId: 'c1',
    kind: 'ENTRY',
    status: 'DRAFT',
    notes: null,
    completedAt: null,
    reportDocumentId: null,
    createdAt: new Date(),
    items,
    acknowledgements: [],
    ...partial,
  }
}

describe('compareInspections', () => {
  it('flags worsened, new and missing items, worst first, ignoring accents and case', () => {
    const entry = inspection([
      item({ room: 'Sala', name: 'Parede', condition: 'EXCELLENT' }),
      item({ room: 'Cozinha', name: 'Pia', condition: 'GOOD' }),
      item({ room: 'Quarto', name: 'Janela', condition: 'GOOD' }),
      item({ room: 'Banheiro', name: 'Box', condition: 'FAIR' }),
    ])
    const exit = inspection([
      item({ room: 'sala', name: 'parede', condition: 'DAMAGED' }),
      item({ room: 'Cozinha', name: 'PIA', condition: 'GOOD' }),
      item({ room: 'Quarto', name: 'Janela', condition: 'GOOD' }),
      item({ room: 'Banheiro', name: 'Box', condition: 'EXCELLENT' }),
      item({ room: 'Varanda', name: 'Piso', condition: 'POOR' }),
    ])
    const differences = compareInspections(entry, exit)
    expect(
      differences.map((entryDifference) => [entryDifference.name, entryDifference.kind]),
    ).toEqual([
      ['parede', 'WORSENED'],
      ['Piso', 'NEW'],
      ['Box', 'IMPROVED'],
    ])
    expect(
      compareInspections(exit, entry).some((difference) => difference.kind === 'MISSING'),
    ).toBe(true)
  })

  it('returns nothing when both inspections match', () => {
    const items = [item({ room: 'Sala', name: 'Piso' })]
    expect(compareInspections(inspection(items), inspection(items))).toEqual([])
  })
})

describe('assertInspectionCompletable', () => {
  it('requires at least one item', () => {
    expect(() => assertInspectionCompletable(inspection([]))).toThrow(/ao menos um item/)
  })

  it('requires a photo for items that are not in good shape', () => {
    const poor = inspection([item({ room: 'Sala', name: 'Piso', condition: 'POOR' })])
    expect(() => assertInspectionCompletable(poor)).toThrow(/foto/)
    const photographed = inspection([
      item({
        room: 'Sala',
        name: 'Piso',
        condition: 'POOR',
        photos: [{ id: 'p', objectKey: 'k', contentType: 'image/jpeg', sizeBytes: 1 }],
      }),
    ])
    expect(() => assertInspectionCompletable(photographed)).not.toThrow()
  })

  it('rejects an inspection that is already completed', () => {
    const done = inspection([item({ room: 'Sala', name: 'Piso' })], { status: 'COMPLETED' })
    expect(() => assertInspectionCompletable(done)).toThrow(/já foi concluída/)
  })
})

describe('assertContractInspectable', () => {
  it('only allows exit inspections on active or closed contracts', () => {
    expect(() => assertContractInspectable('SIGNED', 'ENTRY')).not.toThrow()
    expect(() => assertContractInspectable('SIGNED', 'EXIT')).toThrow()
    expect(() => assertContractInspectable('DRAFT', 'ENTRY')).toThrow()
    expect(() => assertContractInspectable('ACTIVE', 'EXIT')).not.toThrow()
  })
})

describe('pendingAcknowledgementRoles', () => {
  it('lists the roles whose parties have not acknowledged yet, ignoring guarantors', () => {
    const base = inspection([], {
      acknowledgements: [
        {
          userId: 'renter',
          role: 'RENTER',
          agreed: true,
          comment: null,
          acknowledgedAt: new Date(),
        },
      ],
    })
    expect(
      pendingAcknowledgementRoles(base, [
        { userId: 'renter', role: 'RENTER' },
        { userId: 'owner', role: 'LANDLORD' },
        { userId: 'guarantor', role: 'GUARANTOR' },
      ]),
    ).toEqual(['LANDLORD'])
  })
})
