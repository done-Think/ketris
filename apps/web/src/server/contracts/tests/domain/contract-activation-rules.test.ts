import { describe, expect, it } from 'vitest'
import {
  decideManualSignature,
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
  it('aceita a assinatura e devolve o hash do documento comprobatório', () => {
    expect(decideManualSignature(subject(), request)).toEqual({
      documentId: 'doc',
      documentSha256: sha256,
    })
  })

  it.each(['AWAITING_SIGNATURE', 'DRAFT', 'IN_REVIEW', 'SIGNED'] as const)(
    'não bloqueia o estado %s',
    (status) => {
      expect(() => decideManualSignature(subject({ status }), request)).not.toThrow()
    },
  )

  it.each(['ACTIVE', 'CLOSED', 'CANCELED'] as const)('bloqueia o estado %s', (status) => {
    expect(() => decideManualSignature(subject({ status }), request)).toThrow(
      ContractTransitionNotAllowedError,
    )
  })

  it('rejeita parte inexistente', () => {
    expect(() => decideManualSignature(subject(), { ...request, partyId: 'x' })).toThrow(
      ContractPartyNotFoundError,
    )
  })

  it('rejeita parte que já assinou', () => {
    const parties = [
      { id: 'landlord', role: 'LANDLORD' as const, signatureStatus: 'PENDING' as const },
      { id: 'renter', role: 'RENTER' as const, signatureStatus: 'SIGNED' as const },
    ]
    expect(() => decideManualSignature(subject({ parties }), request)).toThrow(
      ContractPartyAlreadySignedError,
    )
  })

  it.each(['LANDLORD', 'RENTER'] as const)('exige a parte %s no contrato', (missing) => {
    const parties = subject().parties.filter((party) => party.role !== missing)
    const partyId = parties[0]!.id
    expect(() => decideManualSignature(subject({ parties }), { ...request, partyId })).toThrow(
      ContractTransitionNotAllowedError,
    )
  })

  it('rejeita documento inexistente', () => {
    expect(() => decideManualSignature(subject(), { ...request, documentId: 'x' })).toThrow(
      ContractDocumentNotFoundError,
    )
  })

  it.each([
    ['sem objectKey', { objectKey: null }],
    ['sem hash', { sha256: null }],
    ['hash malformado', { sha256: 'xyz' }],
    ['hash em maiúsculas', { sha256: 'A'.repeat(64) }],
    ['sem tamanho', { sizeBytes: null }],
    ['tamanho zero', { sizeBytes: 0 }],
    ['acima do limite', { sizeBytes: CONTRACT_DOCUMENT_MAX_BYTES + 1 }],
  ])('exige evidência válida: %s', (_name, patch) => {
    const documents = [{ ...subject().documents[0]!, ...patch }]
    expect(() => decideManualSignature(subject({ documents }), request)).toThrow(
      ContractEvidenceRequiredError,
    )
  })

  it('aceita documento exatamente no tamanho máximo', () => {
    const documents = [{ ...subject().documents[0]!, sizeBytes: CONTRACT_DOCUMENT_MAX_BYTES }]
    expect(() => decideManualSignature(subject({ documents }), request)).not.toThrow()
  })

  it('rejeita documento de outra revisão dos dados', () => {
    const documents = [{ ...subject().documents[0]!, contractRevision: 1 }]
    expect(() => decideManualSignature(subject({ documents }), request)).toThrow(
      ContractDocumentOutdatedError,
    )
  })

  it('aplica as guardas na ordem: estado, parte, assinatura prévia, papéis, documento', () => {
    expect(() =>
      decideManualSignature(subject({ status: 'ACTIVE' }), { partyId: 'x', documentId: 'x' }),
    ).toThrow(ContractTransitionNotAllowedError)
    expect(() => decideManualSignature(subject(), { partyId: 'x', documentId: 'x' })).toThrow(
      ContractPartyNotFoundError,
    )
  })
})

describe('shouldActivateContract', () => {
  it('ativa quando todas as partes assinaram', () => {
    expect(shouldActivateContract(['SIGNED', 'SIGNED'])).toBe(true)
  })
  it('não ativa com assinaturas parciais, pendentes ou ausentes', () => {
    expect(shouldActivateContract(['SIGNED', 'PENDING'])).toBe(false)
    expect(shouldActivateContract(['SIGNED', null])).toBe(false)
    expect(shouldActivateContract(['SIGNED', undefined])).toBe(false)
  })
})

describe('planContractActivation', () => {
  const contract = { amount: 2450.75, dueDay: 5 }

  it.each([
    ['RENT', 'RENTED'],
    ['SALE', 'SOLD'],
    ['BOTH', 'SOLD'],
  ] as const)('imóvel %s passa a %s', (purpose, expected) => {
    expect(planContractActivation(contract, { purpose }, new Date(2031, 0, 1)).propertyStatus).toBe(
      expected,
    )
  })

  it('gera a primeira cobrança com valor do contrato e próximo vencimento', () => {
    expect(
      planContractActivation(contract, { purpose: 'RENT' }, new Date(2031, 0, 1)).firstCharge,
    ).toEqual({
      amount: 2450.75,
      dueDate: new Date(2031, 0, 5),
    })
  })

  it('empurra o vencimento ao mês seguinte quando o dia já passou', () => {
    expect(
      planContractActivation(contract, { purpose: 'RENT' }, new Date(2031, 0, 20)).firstCharge
        .dueDate,
    ).toEqual(new Date(2031, 1, 5))
  })

  it('limita o vencimento ao último dia de meses curtos', () => {
    expect(
      planContractActivation({ amount: 1, dueDay: 31 }, { purpose: 'RENT' }, new Date(2031, 1, 10))
        .firstCharge.dueDate,
    ).toEqual(new Date(2031, 1, 28))
  })

  it('mantém o comportamento atual quando assinado após o vencimento do dia (F-14 fora do escopo)', () => {
    const signedLaterSameDay = new Date(2031, 0, 5, 10)
    expect(
      planContractActivation(contract, { purpose: 'RENT' }, signedLaterSameDay).firstCharge.dueDate,
    ).toEqual(new Date(2031, 1, 5))
  })

  it('preserva o tipo do valor recebido sem convertê-lo', () => {
    const amount = { decimal: '10.10' }
    expect(
      planContractActivation({ amount, dueDay: 5 }, { purpose: 'RENT' }, new Date(2031, 0, 1))
        .firstCharge.amount,
    ).toBe(amount)
  })
})

describe('propertyStatusOnClosure', () => {
  it('inativa imóvel de locação sem outros contratos ativos', () => {
    expect(
      propertyStatusOnClosure(
        { purpose: 'RENT', status: 'RENTED' },
        { hasOtherActiveContracts: false },
      ),
    ).toBe('INACTIVE')
  })
  it('mantém o imóvel quando há outro contrato ativo', () => {
    expect(
      propertyStatusOnClosure(
        { purpose: 'RENT', status: 'RENTED' },
        { hasOtherActiveContracts: true },
      ),
    ).toBeNull()
  })
  it('mantém imóvel vendido', () => {
    expect(
      propertyStatusOnClosure(
        { purpose: 'RENT', status: 'SOLD' },
        { hasOtherActiveContracts: false },
      ),
    ).toBeNull()
  })
  it.each(['SALE', 'BOTH'] as const)('mantém imóvel com finalidade %s', (purpose) => {
    expect(
      propertyStatusOnClosure({ purpose, status: 'SOLD' }, { hasOtherActiveContracts: false }),
    ).toBeNull()
    expect(
      propertyStatusOnClosure({ purpose, status: 'RENTED' }, { hasOtherActiveContracts: false }),
    ).toBeNull()
  })
  it('não decide nada quando o imóvel não existe', () => {
    expect(propertyStatusOnClosure(null, { hasOtherActiveContracts: false })).toBeNull()
  })
})
