import { describe, expect, it, vi } from 'vitest'

import type { ImportRecordRepository } from '@server/data-import/application/ports/import-record-repository.port'
import { CommitContractImportUseCase } from '@server/data-import/application/use-cases/commit-contract-import.use-case'
import {
  ImportPropertyNotFoundError,
  SpreadsheetImportForbiddenError,
} from '@server/data-import/domain/errors'
import type { ContractImportRow } from '@server/data-import/types/contract-import'
import type { ImportRecordClaim } from '@server/data-import/types/import-record'
import type { UserRole } from '@server/auth/domain/user.entity'

const actor = { actorTenantId: 'tenant-1', actorId: 'owner-1', actorRole: 'OWNER' as UserRole }

function row(rowNumber: number, code: string): ContractImportRow {
  return {
    rowNumber,
    code,
    propertyCode: 'IMV-1',
    type: 'RESIDENTIAL',
    amount: 2500,
    dueDay: 10,
    startDate: '2025-03-01',
    endDate: '2027-02-28',
    adjustmentIndex: 'IGPM',
    guaranteeType: 'DEPOSIT',
    notes: null,
    owner: { name: 'Ana', cpf: '52998224725', email: 'ana@example.test', phone: null },
    tenant: { name: 'Rui', cpf: '11144477735', email: 'rui@example.test', phone: null },
    guarantor: null,
  }
}

function records(claims: ImportRecordClaim[], propertyId: string | null): ImportRecordRepository {
  const reserve = vi.fn<ImportRecordRepository['reserve']>()
  for (const claim of claims) reserve.mockResolvedValueOnce(claim)
  return {
    reserve,
    link: vi.fn(),
    release: vi.fn(),
    findEntityId: vi.fn().mockResolvedValue(propertyId),
  }
}

describe('CommitContractImportUseCase', () => {
  it('imports each contract code once, on the property imported with the given code', async () => {
    const repository = records(
      [{ status: 'reserved', id: 'record-1' }, { status: 'linked' }],
      'property-1',
    )
    const importContract = vi.fn().mockResolvedValue('contract-1')
    const useCase = new CommitContractImportUseCase(repository, { importContract })

    const results = await useCase.execute({ ...actor, rows: [row(2, 'CTR-1'), row(3, 'CTR-1')] })

    expect(results.map((result) => result.outcome)).toEqual(['created', 'existing'])
    expect(repository.reserve).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      kind: 'CONTRACT',
      externalKey: 'CTR-1',
      createdById: 'owner-1',
    })
    expect(repository.findEntityId).toHaveBeenCalledWith('tenant-1', 'PROPERTY', 'IMV-1')
    expect(repository.link).toHaveBeenCalledWith('tenant-1', 'record-1', 'contract-1')
    expect(importContract).toHaveBeenCalledTimes(1)
    expect(importContract.mock.calls[0][0]).toMatchObject({ ...actor, propertyId: 'property-1' })
    expect(importContract.mock.calls[0][0].contract).not.toHaveProperty('rowNumber')
  })

  it('fails the row and frees the code when the property was not imported in the tenant', async () => {
    const repository = records([{ status: 'reserved', id: 'record-1' }], null)
    const importContract = vi.fn()
    const useCase = new CommitContractImportUseCase(repository, { importContract })

    const results = await useCase.execute({ ...actor, rows: [row(2, 'CTR-1')] })

    expect(results).toEqual([
      {
        rowNumber: 2,
        outcome: 'failed',
        issues: [
          {
            path: '',
            message: new ImportPropertyNotFoundError().message,
            code: 'IMPORT_PROPERTY_NOT_FOUND',
          },
        ],
      },
    ])
    expect(importContract).not.toHaveBeenCalled()
    expect(repository.release).toHaveBeenCalledWith('tenant-1', 'record-1')
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)('refuses %s', async (actorRole) => {
    const repository = records([], 'property-1')
    const useCase = new CommitContractImportUseCase(repository, { importContract: vi.fn() })

    await expect(useCase.execute({ ...actor, actorRole, rows: [row(2, 'CTR-1')] })).rejects.toThrow(
      SpreadsheetImportForbiddenError,
    )
    expect(repository.reserve).not.toHaveBeenCalled()
  })
})
