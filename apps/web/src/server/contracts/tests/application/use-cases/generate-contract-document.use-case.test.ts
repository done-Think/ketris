import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { GenerateContractDocumentUseCase } from '../../../application/use-cases/generate-contract-document.use-case'
import type { ContractTemplateDocument } from '../../../domain/contract-template'
import { ContractEditingLockedError, ContractNotFoundError } from '../../../domain/errors'
import { contractFixture } from '../../fixtures/contract'

const actor = {
  actorTenantId: 'agency',
  actorId: 'manager',
  actorRole: 'OWNER' as const,
  contractId: 'contract',
}

function setup(
  contract: ReturnType<typeof contractFixture> | null = contractFixture(),
  accountRates: { lateFeeRate: number; monthlyInterestRate: number } | null = null,
) {
  const bytes = new TextEncoder().encode('%PDF-1.7 fake')
  const contracts = { findById: vi.fn().mockResolvedValue(contract) }
  const documents = { create: vi.fn(async (descriptor) => ({ id: descriptor.id })) }
  const storage = { put: vi.fn().mockResolvedValue(undefined) }
  const renderer = { render: vi.fn().mockResolvedValue(bytes) }
  const lateFeeDefaults = { find: vi.fn().mockResolvedValue(accountRates) }
  const useCase = new GenerateContractDocumentUseCase(
    contracts as never,
    documents as never,
    storage as never,
    renderer,
    { generate: () => 'doc-1' },
    lateFeeDefaults,
  )
  return { useCase, contracts, documents, storage, renderer, bytes, lateFeeDefaults }
}

describe('GenerateContractDocumentUseCase', () => {
  it('stores the PDF and registers it for the current revision', async () => {
    const { useCase, documents, storage, bytes } = setup(contractFixture({ dataRevision: 3 }))
    await useCase.execute(actor)
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    expect(storage.put).toHaveBeenCalledWith('contracts/agency/contract/doc-1.pdf', bytes, sha256)
    expect(documents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'doc-1',
        dataRevision: 3,
        sha256,
        size: bytes.byteLength,
        name: 'contrato-CTR-2031-0001-v1.pdf',
      }),
      expect.objectContaining({ tenantId: 'agency', actorId: 'manager' }),
    )
  })

  it('numbers each generation as a new version', async () => {
    const existing = { id: 'old', name: 'contrato-CTR-2031-0001-v1.pdf' }
    const { useCase, documents } = setup(
      contractFixture({ documents: [existing as never, { id: 'x', name: 'scan.pdf' } as never] }),
    )
    await useCase.execute(actor)
    expect(documents.create.mock.calls[0][0].name).toBe('contrato-CTR-2031-0001-v2.pdf')
  })

  it('does not store anything for a missing or locked contract', async () => {
    const missing = setup(null)
    await expect(missing.useCase.execute(actor)).rejects.toBeInstanceOf(ContractNotFoundError)
    const locked = setup(contractFixture({ status: 'ACTIVE' }))
    await expect(locked.useCase.execute(actor)).rejects.toBeInstanceOf(ContractEditingLockedError)
    expect(locked.storage.put).not.toHaveBeenCalled()
  })

  it('writes the account late fee rates in a contract that follows the account', async () => {
    const { useCase, renderer, lateFeeDefaults } = setup(
      contractFixture({ lateFeeRate: null, monthlyInterestRate: null }),
      { lateFeeRate: 2, monthlyInterestRate: 1 },
    )
    await useCase.execute(actor)
    expect(lateFeeDefaults.find).toHaveBeenCalledWith('agency')
    const document: ContractTemplateDocument = renderer.render.mock.calls[0][0]
    expect(document.sections.flatMap((section) => section.paragraphs).join('\n')).toContain(
      'multa de 2% sobre o valor devido e juros de 1% ao mês',
    )
  })
})
