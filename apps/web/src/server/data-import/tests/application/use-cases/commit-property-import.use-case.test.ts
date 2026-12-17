import { describe, expect, it, vi } from 'vitest'

import type { ImportRecordRepository } from '@server/data-import/application/ports/import-record-repository.port'
import { CommitPropertyImportUseCase } from '@server/data-import/application/use-cases/commit-property-import.use-case'
import {
  ImportOwnerContactNotFoundError,
  ImportRowInProgressError,
  SpreadsheetImportForbiddenError,
} from '@server/data-import/domain/errors'
import type { ImportRecordClaim } from '@server/data-import/types/import-record'
import type { PropertyImportRow } from '@server/data-import/types/property-import'
import type { UserRole } from '@server/auth/domain/user.entity'

const actor = { actorTenantId: 'tenant-1', actorId: 'owner-1', actorRole: 'OWNER' as UserRole }

function row(rowNumber: number, code: string): PropertyImportRow {
  return {
    rowNumber,
    code,
    title: 'Apto',
    purpose: 'RENT',
    type: 'APARTMENT',
    price: 2000,
    rentalPrice: null,
    condoFee: null,
    propertyTax: null,
    bedrooms: null,
    bathrooms: null,
    parkingSpots: null,
    areaSqm: null,
    street: 'Rua A',
    number: '1',
    complement: null,
    neighborhood: 'Centro',
    city: 'Pouso Alegre',
    state: 'MG',
    zipCode: '37550000',
    ownerEmail: null,
    description: null,
  }
}

function records(claims: ImportRecordClaim[]): ImportRecordRepository {
  const reserve = vi.fn<ImportRecordRepository['reserve']>()
  for (const claim of claims) reserve.mockResolvedValueOnce(claim)
  return { reserve, link: vi.fn(), release: vi.fn(), findEntityId: vi.fn() }
}

describe('CommitPropertyImportUseCase', () => {
  it('creates a property once per spreadsheet code and keeps the reservation in the tenant', async () => {
    const repository = records([{ status: 'reserved', id: 'record-1' }, { status: 'linked' }])
    const importProperty = vi.fn().mockResolvedValue('property-1')
    const useCase = new CommitPropertyImportUseCase(repository, { importProperty })

    const results = await useCase.execute({ ...actor, rows: [row(2, 'IMV-1'), row(3, 'IMV-1')] })

    expect(results.map((result) => result.outcome)).toEqual(['created', 'existing'])
    expect(repository.reserve).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      kind: 'PROPERTY',
      externalKey: 'IMV-1',
      createdById: 'owner-1',
    })
    expect(repository.link).toHaveBeenCalledWith('tenant-1', 'record-1', 'property-1')
    expect(importProperty).toHaveBeenCalledTimes(1)
    expect(importProperty.mock.calls[0][0].property).not.toHaveProperty('rowNumber')
  })

  it('frees the code when the property cannot be created, so the row can be sent again', async () => {
    const repository = records([{ status: 'reserved', id: 'record-1' }])
    const useCase = new CommitPropertyImportUseCase(repository, {
      importProperty: vi.fn().mockRejectedValue(new ImportOwnerContactNotFoundError()),
    })

    const results = await useCase.execute({ ...actor, rows: [row(2, 'IMV-1')] })

    expect(results).toEqual([
      {
        rowNumber: 2,
        outcome: 'failed',
        issues: [
          {
            path: '',
            message: new ImportOwnerContactNotFoundError().message,
            code: 'IMPORT_OWNER_CONTACT_NOT_FOUND',
          },
        ],
      },
    ])
    expect(repository.release).toHaveBeenCalledWith('tenant-1', 'record-1')
    expect(repository.link).not.toHaveBeenCalled()
  })

  it('fails the row, without touching the reservation, while another request imports the code', async () => {
    const repository = records([{ status: 'pending' }])
    const importProperty = vi.fn()
    const useCase = new CommitPropertyImportUseCase(repository, { importProperty })

    const results = await useCase.execute({ ...actor, rows: [row(2, 'IMV-1')] })

    expect(results).toEqual([
      {
        rowNumber: 2,
        outcome: 'failed',
        issues: [
          {
            path: '',
            message: new ImportRowInProgressError().message,
            code: 'IMPORT_ROW_IN_PROGRESS',
          },
        ],
      },
    ])
    expect(importProperty).not.toHaveBeenCalled()
    expect(repository.release).not.toHaveBeenCalled()
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)('refuses %s', async (actorRole) => {
    const repository = records([])
    const useCase = new CommitPropertyImportUseCase(repository, { importProperty: vi.fn() })

    await expect(useCase.execute({ ...actor, actorRole, rows: [row(2, 'IMV-1')] })).rejects.toThrow(
      SpreadsheetImportForbiddenError,
    )
    expect(repository.reserve).not.toHaveBeenCalled()
  })
})
