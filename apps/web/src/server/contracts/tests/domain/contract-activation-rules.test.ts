import { describe, expect, it } from 'vitest'
import {
  assertPropertyFreeForActivation,
  decideManualSignature,
  importedContractActivatedAt,
  planContractActivation,
  propertyStatusOnClosure,
  shouldActivateContract,
} from '../../domain/contract-activation-rules'
import {
  ContractDocumentNotFoundError,
  ContractDocumentOutdatedError,
  ContractEvidenceRequiredError,
  ContractPartyAlreadySignedError,
  ContractPartyNotFoundError,
  ContractPropertyHasActiveContractError,
  ContractTransitionNotAllowedError,
} from '../../domain/errors'
import { CONTRACT_DOCUMENT_MAX_BYTES } from '../../config/document-limits'
import type { ContractSignatureSubject } from '../../types/contract-activation'

const sha256 = 'a'.repeat(64)

function subject(overrides: Partial<ContractSignatureSubject> = {}): ContractSignatureSubject {
  return {
    status: 'AWAITING_SIGNATURE',
    dataRevision: 2,
    parties: [
      { id: 'landlord', role: 'LANDLORD', signatureStatus: 'PENDING' },
      { id: 'renter', role: 'RENTER', signatureStatus: 'PENDING' },
    ],
    documents: [{ id: 'doc', objectKey: 'key', sha256, sizeBytes: 1024, contractRevision: 2 }],
    ...overrides,
  }
}
const request = { partyId: 'renter', documentId: 'doc' }

describe('decideManualSignature', () => {
  it('accepts the signature and returns the hash of the evidence document', () => {
    expect(decideManualSignature(subject(), request)).toEqual({
      documentId: 'doc',
      documentSha256: sha256,
    })
  })

  it.each(['AWAITING_SIGNATURE', 'DRAFT', 'IN_REVIEW', 'SIGNED'] as const)(
    'does not block the %s status',
    (status) => {
      expect(() => decideManualSignature(subject({ status }), request)).not.toThrow()
    },
  )

  it.each(['ACTIVE', 'CLOSED', 'CANCELED'] as const)('blocks the %s status', (status) => {
    expect(() => decideManualSignature(subject({ status }), request)).toThrow(
      ContractTransitionNotAllowedError,
    )
  })

  it('rejects a missing party', () => {
    expect(() => decideManualSignature(subject(), { ...request, partyId: 'x' })).toThrow(
      ContractPartyNotFoundError,
    )
  })

  it('rejects a party that has already signed', () => {
    const parties = [
      { id: 'landlord', role: 'LANDLORD' as const, signatureStatus: 'PENDING' as const },
      { id: 'renter', role: 'RENTER' as const, signatureStatus: 'SIGNED' as const },
    ]
    expect(() => decideManualSignature(subject({ parties }), request)).toThrow(
      ContractPartyAlreadySignedError,
    )
  })

  it.each(['LANDLORD', 'RENTER'] as const)('requires the %s party in the contract', (missing) => {
    const parties = subject().parties.filter((party) => party.role !== missing)
    const partyId = parties[0]!.id
    expect(() => decideManualSignature(subject({ parties }), { ...request, partyId })).toThrow(
      ContractTransitionNotAllowedError,
    )
  })

  it('rejects a missing document', () => {
    expect(() => decideManualSignature(subject(), { ...request, documentId: 'x' })).toThrow(
      ContractDocumentNotFoundError,
    )
  })

  it.each([
    ['without objectKey', { objectKey: null }],
    ['without hash', { sha256: null }],
    ['malformed hash', { sha256: 'xyz' }],
    ['uppercase hash', { sha256: 'A'.repeat(64) }],
    ['without size', { sizeBytes: null }],
    ['zero size', { sizeBytes: 0 }],
    ['over the limit', { sizeBytes: CONTRACT_DOCUMENT_MAX_BYTES + 1 }],
  ])('requires valid evidence: %s', (_name, patch) => {
    const documents = [{ ...subject().documents[0]!, ...patch }]
    expect(() => decideManualSignature(subject({ documents }), request)).toThrow(
      ContractEvidenceRequiredError,
    )
  })

  it('accepts a document of exactly the maximum size', () => {
    const documents = [{ ...subject().documents[0]!, sizeBytes: CONTRACT_DOCUMENT_MAX_BYTES }]
    expect(() => decideManualSignature(subject({ documents }), request)).not.toThrow()
  })

  it('rejects a document from another data revision', () => {
    const documents = [{ ...subject().documents[0]!, contractRevision: 1 }]
    expect(() => decideManualSignature(subject({ documents }), request)).toThrow(
      ContractDocumentOutdatedError,
    )
  })

  it('applies the guards in order: status, party, previous signature, roles, document', () => {
    expect(() =>
      decideManualSignature(subject({ status: 'ACTIVE' }), { partyId: 'x', documentId: 'x' }),
    ).toThrow(ContractTransitionNotAllowedError)
    expect(() => decideManualSignature(subject(), { partyId: 'x', documentId: 'x' })).toThrow(
      ContractPartyNotFoundError,
    )
  })
})

describe('shouldActivateContract', () => {
  it('activates when every party has signed', () => {
    expect(shouldActivateContract(['SIGNED', 'SIGNED'])).toBe(true)
  })
  it('does not activate with partial, pending or missing signatures', () => {
    expect(shouldActivateContract(['SIGNED', 'PENDING'])).toBe(false)
    expect(shouldActivateContract(['SIGNED', null])).toBe(false)
    expect(shouldActivateContract(['SIGNED', undefined])).toBe(false)
  })
})

describe('planContractActivation', () => {
  const startDate = new Date('2030-01-01T00:00:00.000Z')
  const endDate = new Date('2032-12-31T00:00:00.000Z')
  const contract = { amount: 2450.75, dueDay: 5, startDate, endDate }
  const at = (iso: string) => new Date(iso)

  it.each([
    ['RENT', 'RENTED'],
    ['SALE', 'SOLD'],
    ['BOTH', 'SOLD'],
  ] as const)('a %s property becomes %s', (purpose, expected) => {
    expect(
      planContractActivation(contract, { purpose }, at('2031-01-01T15:00:00Z')).propertyStatus,
    ).toBe(expected)
  })

  it('generates the first charge with the contract amount and the next due date', () => {
    expect(
      planContractActivation(contract, { purpose: 'RENT' }, at('2031-01-01T15:00:00Z')).charges[0],
    ).toEqual({
      amount: 2450.75,
      dueDate: new Date('2031-01-05T00:00:00.000Z'),
    })
  })

  it('generates one charge per month until the contract ends, all with the contract amount', () => {
    const { charges } = planContractActivation(
      { ...contract, endDate: new Date('2031-04-30T00:00:00.000Z') },
      { purpose: 'RENT' },
      at('2031-01-01T15:00:00Z'),
    )
    expect(charges.map((charge) => charge.dueDate.toISOString().slice(0, 10))).toEqual([
      '2031-01-05',
      '2031-02-05',
      '2031-03-05',
      '2031-04-05',
    ])
    expect(charges.every((charge) => charge.amount === 2450.75)).toBe(true)
  })

  it.each(['SALE', 'BOTH'] as const)('a %s property generates a single charge', (purpose) => {
    expect(
      planContractActivation(contract, { purpose }, at('2031-01-01T15:00:00Z')).charges,
    ).toHaveLength(1)
  })

  it('moves the due date to the next month when the day has already passed', () => {
    expect(
      planContractActivation(contract, { purpose: 'RENT' }, at('2031-01-20T15:00:00Z')).charges[0]
        ?.dueDate,
    ).toEqual(new Date('2031-02-05T00:00:00.000Z'))
  })

  it('caps the due date at the last day of short months', () => {
    expect(
      planContractActivation(
        { amount: 1, dueDay: 31, startDate, endDate },
        { purpose: 'RENT' },
        at('2031-02-10T15:00:00Z'),
      ).charges[0]?.dueDate,
    ).toEqual(new Date('2031-02-28T00:00:00.000Z'))
  })

  it('is due on the same day when signed on the due day itself (F-14)', () => {
    expect(
      planContractActivation(contract, { purpose: 'RENT' }, at('2031-01-05T13:00:00Z')).charges[0]
        ?.dueDate,
    ).toEqual(new Date('2031-01-05T00:00:00.000Z'))
  })

  it('does not generate a charge before the lease starts (N-CR-1)', () => {
    expect(
      planContractActivation(
        { amount: 1, dueDay: 10, startDate: new Date('2031-03-01T00:00:00.000Z'), endDate },
        { purpose: 'RENT' },
        at('2031-01-20T15:00:00Z'),
      ).charges[0]?.dueDate,
    ).toEqual(new Date('2031-03-10T00:00:00.000Z'))
  })

  it('keeps the type of the received amount without converting it', () => {
    const amount = { decimal: '10.10' }
    expect(
      planContractActivation(
        { amount, dueDay: 5, startDate, endDate },
        { purpose: 'RENT' },
        at('2031-01-01T15:00:00Z'),
      ).charges[0]?.amount,
    ).toBe(amount)
  })
})

describe('propertyStatusOnClosure', () => {
  it('deactivates a rental property without other active contracts', () => {
    expect(
      propertyStatusOnClosure(
        { purpose: 'RENT', status: 'RENTED' },
        { hasOtherActiveContracts: false },
      ),
    ).toBe('INACTIVE')
  })
  it('keeps the property when there is another active contract', () => {
    expect(
      propertyStatusOnClosure(
        { purpose: 'RENT', status: 'RENTED' },
        { hasOtherActiveContracts: true },
      ),
    ).toBeNull()
  })
  it('keeps a sold property', () => {
    expect(
      propertyStatusOnClosure(
        { purpose: 'RENT', status: 'SOLD' },
        { hasOtherActiveContracts: false },
      ),
    ).toBeNull()
  })
  it.each(['SALE', 'BOTH'] as const)('keeps a property with the %s purpose', (purpose) => {
    expect(
      propertyStatusOnClosure({ purpose, status: 'SOLD' }, { hasOtherActiveContracts: false }),
    ).toBeNull()
    expect(
      propertyStatusOnClosure({ purpose, status: 'RENTED' }, { hasOtherActiveContracts: false }),
    ).toBeNull()
  })
  it('decides nothing when the property does not exist', () => {
    expect(propertyStatusOnClosure(null, { hasOtherActiveContracts: false })).toBeNull()
  })
})

describe('assertPropertyFreeForActivation', () => {
  it('allows activation when the property has no other active contract', () => {
    expect(() => assertPropertyFreeForActivation({ otherActiveContracts: 0 })).not.toThrow()
  })

  it('refuses activation when the property already has another active contract', () => {
    expect(() => assertPropertyFreeForActivation({ otherActiveContracts: 1 })).toThrow(
      ContractPropertyHasActiveContractError,
    )
  })
})

describe('importedContractActivatedAt', () => {
  const now = new Date('2026-12-13T13:00:00.000Z')

  it('keeps a start in the past on the same day in São Paulo', () => {
    const activatedAt = importedContractActivatedAt(new Date('2025-03-01T00:00:00.000Z'), now)

    expect(activatedAt).toEqual(new Date('2025-03-01T15:00:00.000Z'))
    expect(
      new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(activatedAt),
    ).toBe('01/03/2025')
  })

  it('uses now for a start in the future or later today in São Paulo', () => {
    expect(importedContractActivatedAt(new Date('2027-02-01T00:00:00.000Z'), now)).toEqual(now)
    expect(importedContractActivatedAt(new Date('2026-12-13T00:00:00.000Z'), now)).toEqual(now)
  })
})
