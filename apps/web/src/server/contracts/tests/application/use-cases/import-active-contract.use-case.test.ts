import { describe, expect, it, vi } from 'vitest'

import type { UserRole } from '@server/auth/domain/user.entity'
import { ForbiddenError } from '@server/shared/errors'
import type { ImportedContractRepository } from '../../../application/ports/imported-contract-repository.port'
import { ImportActiveContractUseCase } from '../../../application/use-cases/import-active-contract.use-case'
import { GuarantorPartyRequiredError } from '../../../domain/errors'
import type { ImportActiveContractInput } from '../../../types/use-case-inputs'

const owner = { name: 'Ana Locadora', cpf: '52998224725', email: 'ana@example.test', phone: null }
const tenant = { name: 'Rui Locatário', cpf: '11144477735', email: 'rui@example.test', phone: null }

function input(overrides: Partial<ImportActiveContractInput> = {}): ImportActiveContractInput {
  return {
    actorTenantId: 'tenant-1',
    actorId: 'owner-1',
    actorRole: 'OWNER',
    propertyId: 'property-1',
    amount: 2500,
    type: 'RESIDENTIAL',
    dueDay: 10,
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: new Date('2028-12-31T00:00:00.000Z'),
    adjustmentIndex: 'IGPM',
    guaranteeType: 'DEPOSIT',
    notes: null,
    owner,
    tenant,
    guarantor: null,
    ...overrides,
  }
}

function repository(): ImportedContractRepository {
  return { createActive: vi.fn().mockResolvedValue('contract-1') }
}

describe('ImportActiveContractUseCase', () => {
  it('creates the active contract in the tenant of the manager', async () => {
    const contracts = repository()

    await expect(new ImportActiveContractUseCase(contracts).execute(input())).resolves.toBe(
      'contract-1',
    )
    expect(contracts.createActive).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      actorId: 'owner-1',
      propertyId: 'property-1',
      amount: 2500,
      type: 'RESIDENTIAL',
      dueDay: 10,
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2028-12-31T00:00:00.000Z'),
      adjustmentIndex: 'IGPM',
      guaranteeType: 'DEPOSIT',
      notes: null,
      owner,
      tenant,
      guarantor: null,
    })
  })

  it('requires the guarantor party when the guarantee is a guarantor', async () => {
    const contracts = repository()

    await expect(
      new ImportActiveContractUseCase(contracts).execute(input({ guaranteeType: 'GUARANTOR' })),
    ).rejects.toThrow(GuarantorPartyRequiredError)
    expect(contracts.createActive).not.toHaveBeenCalled()
  })

  it.each<UserRole>(['AGENT', 'RENTER', 'PROPERTY_OWNER'])('refuses %s', async (actorRole) => {
    const contracts = repository()

    await expect(
      new ImportActiveContractUseCase(contracts).execute(input({ actorRole })),
    ).rejects.toThrow(ForbiddenError)
    expect(contracts.createActive).not.toHaveBeenCalled()
  })
})
