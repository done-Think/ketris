import { describe, expect, it, vi } from 'vitest'
import {
  ContractNotFoundError,
  ContractPartyAlreadySignedError,
  ContractPartyNotFoundError,
  ContractRenterForbiddenError,
  GuarantorPartyRequiredError,
  OpportunityAlreadyHasContractError,
  OpportunityNotAcceptedError,
  OpportunityNotFoundError,
} from '../../../domain/errors'
import type { Contract } from '../../../domain/contract.entity'
import type { ContractRepository } from '../../../application/ports/contract-repository.port'
import { CreateContractFromOpportunityUseCase } from '../../../application/use-cases/create-contract-from-opportunity.use-case'
import { GetContractUseCase } from '../../../application/use-cases/get-contract.use-case'
import { ListContractsUseCase } from '../../../application/use-cases/list-contracts.use-case'
import { SignContractPartyUseCase } from '../../../application/use-cases/sign-contract-party.use-case'

const contract: Contract = {
  id: 'contract-1',
  dataRevision: 0,
  createdBy: null,
  cancelledAt: null,
  cancelledBy: null,
  cancellationReason: null,
  closedAt: null,
  closedBy: null,
  closingReason: null,
  tenantId: 'tenant-1',
  agencyName: 'Imobiliária',
  propertyId: 'property-1',
  property: { title: 'Apartamento', address: 'Rua do contrato' },
  opportunityId: 'opportunity-1',
  code: 'CTR-2026-0001',
  type: 'RESIDENTIAL',
  amount: 2500,
  dueDay: 5,
  startDate: new Date('2026-10-01T00:00:00.000Z'),
  endDate: new Date('2027-10-01T00:00:00.000Z'),
  adjustmentIndex: 'IGPM',
  guaranteeType: 'DEPOSIT',
  notes: null,
  lateFeeRate: null,
  monthlyInterestRate: null,
  status: 'AWAITING_SIGNATURE',
  activatedAt: null,
  activatedBy: null,
  createdAt: new Date('2026-09-29T00:00:00.000Z'),
  updatedAt: new Date('2026-09-29T00:00:00.000Z'),
  parties: [
    {
      id: 'party-owner',
      userId: null,
      role: 'LANDLORD',
      name: 'Bruno Oliveira',
      cpf: '11111111111',
      email: 'bruno@example.com',
      phone: null,
      signatureMethod: null,
      signatureDocumentId: null,
      signatureDocumentHash: null,
      createdAt: null,
      updatedAt: null,
      signatureStatus: 'PENDING',
      signedAt: null,
      signedBy: null,
    },
    {
      id: 'party-tenant',
      userId: null,
      role: 'RENTER',
      name: 'Mariana Souza',
      cpf: '22222222222',
      email: 'mariana@example.com',
      phone: null,
      signatureMethod: null,
      signatureDocumentId: null,
      signatureDocumentHash: null,
      createdAt: null,
      updatedAt: null,
      signatureStatus: 'SIGNED',
      signedAt: new Date('2026-09-29T00:00:00.000Z'),
      signedBy: { id: 'agent-1', name: 'Camila Rocha' },
    },
  ],
  documents: [],
}

function createRepository(overrides?: Partial<ContractRepository>): ContractRepository {
  return {
    findEligibleOpportunity: vi.fn().mockResolvedValue({
      id: 'opportunity-1',
      propertyId: 'property-1',
      status: 'ACCEPTED',
      hasContract: false,
    }),
    create: vi.fn().mockResolvedValue(contract),
    findMany: vi.fn().mockResolvedValue({ items: [], totalCount: 0 }),
    findById: vi.fn().mockResolvedValue(contract),
    signParty: vi.fn().mockResolvedValue({ ...contract, status: 'ACTIVE' }),
    ...overrides,
  }
}

const baseCreateInput = {
  actorTenantId: 'tenant-1',
  actorId: 'agent-1',
  actorRole: 'AGENT' as const,
  opportunityId: 'opportunity-1',
  type: 'RESIDENTIAL' as const,
  dueDay: 5,
  startDate: new Date('2026-10-01T00:00:00.000Z'),
  endDate: new Date('2027-10-01T00:00:00.000Z'),
  adjustmentIndex: 'IGPM' as const,
  guaranteeType: 'DEPOSIT' as const,
  notes: null,
  owner: { name: 'Bruno Oliveira', cpf: '11111111111', email: 'bruno@example.com', phone: null },
  tenant: { name: 'Mariana Souza', cpf: '22222222222', email: 'mariana@example.com', phone: null },
  guarantor: null,
}

describe('CreateContractFromOpportunityUseCase', () => {
  it('throws ForbiddenError when the actor is RENTER', async () => {
    const useCase = new CreateContractFromOpportunityUseCase(createRepository())

    await expect(
      useCase.execute({ ...baseCreateInput, actorRole: 'RENTER' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('looks up the AGENT opportunity only among the properties they are responsible for', async () => {
    const repository = createRepository()
    const useCase = new CreateContractFromOpportunityUseCase(repository)

    await useCase.execute(baseCreateInput)

    expect(repository.findEligibleOpportunity).toHaveBeenCalledWith('tenant-1', 'opportunity-1', {
      responsibleId: 'agent-1',
    })
  })

  it('responds 404 and does not create when the AGENT is not responsible for the property', async () => {
    const repository = createRepository({
      findEligibleOpportunity: vi.fn().mockResolvedValue(null),
    })
    const useCase = new CreateContractFromOpportunityUseCase(repository)

    await expect(useCase.execute({ ...baseCreateInput, actorId: 'agent-2' })).rejects.toThrow(
      OpportunityNotFoundError,
    )
    expect(repository.create).not.toHaveBeenCalled()
  })

  it.each(['OWNER'] as const)(
    'lets %s create from any accepted opportunity of the tenant',
    async (actorRole) => {
      const repository = createRepository()
      const useCase = new CreateContractFromOpportunityUseCase(repository)

      await useCase.execute({ ...baseCreateInput, actorId: 'user-1', actorRole })

      expect(repository.findEligibleOpportunity).toHaveBeenCalledWith(
        'tenant-1',
        'opportunity-1',
        {},
      )
    },
  )

  it('throws GuarantorPartyRequiredError when the guarantee is a guarantor without guarantor data', async () => {
    const useCase = new CreateContractFromOpportunityUseCase(createRepository())

    await expect(
      useCase.execute({ ...baseCreateInput, guaranteeType: 'GUARANTOR', guarantor: null }),
    ).rejects.toThrow(GuarantorPartyRequiredError)
  })

  it('throws OpportunityNotFoundError when the opportunity does not exist in the tenant', async () => {
    const repository = createRepository({
      findEligibleOpportunity: vi.fn().mockResolvedValue(null),
    })
    const useCase = new CreateContractFromOpportunityUseCase(repository)

    await expect(useCase.execute(baseCreateInput)).rejects.toThrow(OpportunityNotFoundError)
  })

  it('throws OpportunityAlreadyHasContractError when the opportunity already has a contract', async () => {
    const repository = createRepository({
      findEligibleOpportunity: vi.fn().mockResolvedValue({
        id: 'opportunity-1',
        propertyId: 'property-1',
        status: 'ACCEPTED',
        hasContract: true,
      }),
    })
    const useCase = new CreateContractFromOpportunityUseCase(repository)

    await expect(useCase.execute(baseCreateInput)).rejects.toThrow(
      OpportunityAlreadyHasContractError,
    )
  })

  it('throws OpportunityNotAcceptedError when the opportunity is not accepted', async () => {
    const repository = createRepository({
      findEligibleOpportunity: vi.fn().mockResolvedValue({
        id: 'opportunity-1',
        propertyId: 'property-1',
        status: 'IN_NEGOTIATION',
        hasContract: false,
      }),
    })
    const useCase = new CreateContractFromOpportunityUseCase(repository)

    await expect(useCase.execute(baseCreateInput)).rejects.toThrow(OpportunityNotAcceptedError)
  })

  it('creates the contract with landlord and renter when eligible', async () => {
    const repository = createRepository()
    const useCase = new CreateContractFromOpportunityUseCase(repository)

    const result = await useCase.execute(baseCreateInput)

    expect(result).toEqual(contract)
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        opportunityId: 'opportunity-1',
        parties: [
          expect.objectContaining({ role: 'LANDLORD', name: 'Bruno Oliveira' }),
          expect.objectContaining({ role: 'RENTER', name: 'Mariana Souza' }),
        ],
      }),
      { responsibleId: 'agent-1' },
    )
  })

  it('includes the guarantor party when the guarantee is a guarantor and the data was given', async () => {
    const repository = createRepository()
    const useCase = new CreateContractFromOpportunityUseCase(repository)
    const guarantor = {
      name: 'Carlos Fiador',
      cpf: '33333333333',
      email: 'carlos@example.com',
      phone: null,
    }

    await useCase.execute({ ...baseCreateInput, guaranteeType: 'GUARANTOR', guarantor })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        parties: [
          expect.objectContaining({ role: 'LANDLORD' }),
          expect.objectContaining({ role: 'RENTER' }),
          expect.objectContaining({ role: 'GUARANTOR', name: 'Carlos Fiador' }),
        ],
      }),
      { responsibleId: 'agent-1' },
    )
  })
})

describe('ListContractsUseCase', () => {
  it.each(['OWNER'] as const)(
    'lists every contract of the tenant for %s, without filtering by responsible agent, plus the ones where they are the linked landlord',
    async (actorRole) => {
      const repository = createRepository()
      const useCase = new ListContractsUseCase(repository)

      await useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole,
        status: 'ACTIVE',
      })

      expect(repository.findMany).toHaveBeenCalledWith(
        { status: 'ACTIVE' },
        { kind: 'tenant', tenantId: 'tenant-1', landlordUserId: 'user-1' },
      )
    },
  )

  it('restricts the AGENT list to the properties they are responsible for', async () => {
    const repository = createRepository()
    const useCase = new ListContractsUseCase(repository)

    await useCase.execute({ actorTenantId: 'tenant-1', actorId: 'agent-1', actorRole: 'AGENT' })

    expect(repository.findMany).toHaveBeenCalledWith(
      {},
      { kind: 'tenant', tenantId: 'tenant-1', responsibleId: 'agent-1' },
    )
  })

  it('lists for the RENTER only the contracts where they are the linked party, in any tenant', async () => {
    const repository = createRepository()
    const useCase = new ListContractsUseCase(repository)

    await useCase.execute({
      actorTenantId: 'locatarios',
      actorId: 'renter-1',
      actorRole: 'RENTER',
      search: 'Jardins',
      page: 2,
    })

    expect(repository.findMany).toHaveBeenCalledWith(
      { search: 'Jardins', page: 2 },
      { kind: 'party', userId: 'renter-1' },
    )
  })
})

describe('GetContractUseCase', () => {
  const baseGetInput = {
    actorTenantId: 'tenant-1',
    actorId: 'user-1',
    actorRole: 'OWNER' as const,
    contractId: 'contract-1',
  }

  it('throws ContractNotFoundError when the contract does not exist in the tenant', async () => {
    const repository = createRepository({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new GetContractUseCase(repository)

    await expect(useCase.execute({ ...baseGetInput, contractId: 'missing' })).rejects.toThrow(
      ContractNotFoundError,
    )
  })

  it('returns the contract when found, without filtering by responsible agent for OWNER', async () => {
    const repository = createRepository()
    const useCase = new GetContractUseCase(repository)

    const result = await useCase.execute(baseGetInput)

    expect(result).toEqual(contract)
    expect(repository.findById).toHaveBeenCalledWith('contract-1', {
      kind: 'tenant',
      tenantId: 'tenant-1',
      landlordUserId: expect.any(String),
    })
  })

  it('looks up the AGENT contract only among the properties they are responsible for', async () => {
    const repository = createRepository()
    const useCase = new GetContractUseCase(repository)

    await useCase.execute({ ...baseGetInput, actorId: 'agent-1', actorRole: 'AGENT' })

    expect(repository.findById).toHaveBeenCalledWith('contract-1', {
      kind: 'tenant',
      tenantId: 'tenant-1',
      responsibleId: 'agent-1',
    })
  })

  it('responds 404 to the AGENT when the contract belongs to a property assigned to another agent', async () => {
    const repository = createRepository({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new GetContractUseCase(repository)

    await expect(
      useCase.execute({ ...baseGetInput, actorId: 'agent-2', actorRole: 'AGENT' }),
    ).rejects.toThrow(ContractNotFoundError)
  })

  it('looks up the RENTER contract only among the contracts where they are the linked party', async () => {
    const repository = createRepository()
    const useCase = new GetContractUseCase(repository)

    await useCase.execute({
      ...baseGetInput,
      actorTenantId: 'locatarios',
      actorId: 'renter-1',
      actorRole: 'RENTER',
    })

    expect(repository.findById).toHaveBeenCalledWith('contract-1', {
      kind: 'party',
      userId: 'renter-1',
    })
  })

  it('responds 404 to the RENTER when they are not a linked party of the contract', async () => {
    const repository = createRepository({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new GetContractUseCase(repository)

    await expect(
      useCase.execute({ ...baseGetInput, actorId: 'renter-2', actorRole: 'RENTER' }),
    ).rejects.toThrow(ContractNotFoundError)
  })
})

describe('SignContractPartyUseCase', () => {
  const baseSignInput = {
    actorTenantId: 'tenant-1',
    actorId: 'agent-1',
    actorRole: 'AGENT' as const,
    contractId: 'contract-1',
    partyId: 'party-owner',
    documentId: 'proof-1',
    clientIp: null,
    userAgent: 'Contracts unit test',
  }

  it('throws 403 when the actor is RENTER, without querying the repository', async () => {
    const repository = createRepository()
    const useCase = new SignContractPartyUseCase(repository)

    await expect(
      useCase.execute({ ...baseSignInput, actorId: 'renter-1', actorRole: 'RENTER' }),
    ).rejects.toThrow(ContractRenterForbiddenError)
    expect(repository.findById).not.toHaveBeenCalled()
  })

  it('throws ContractNotFoundError when the contract does not exist in the tenant', async () => {
    const repository = createRepository({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new SignContractPartyUseCase(repository)

    await expect(useCase.execute({ ...baseSignInput, contractId: 'missing' })).rejects.toThrow(
      ContractNotFoundError,
    )
  })

  it('looks up the AGENT contract only among the properties they are responsible for', async () => {
    const repository = createRepository()
    const useCase = new SignContractPartyUseCase(repository)

    await useCase.execute(baseSignInput)

    expect(repository.findById).toHaveBeenCalledWith('contract-1', {
      kind: 'tenant',
      tenantId: 'tenant-1',
      responsibleId: 'agent-1',
    })
  })

  it('does not sign and responds 404 when the AGENT is not responsible for the property', async () => {
    const repository = createRepository({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new SignContractPartyUseCase(repository)

    await expect(useCase.execute({ ...baseSignInput, actorId: 'agent-2' })).rejects.toThrow(
      ContractNotFoundError,
    )
    expect(repository.signParty).not.toHaveBeenCalled()
  })

  it('lets the OWNER sign any contract of the tenant', async () => {
    const repository = createRepository()
    const useCase = new SignContractPartyUseCase(repository)

    await useCase.execute({ ...baseSignInput, actorId: 'admin-1', actorRole: 'OWNER' })
    await useCase.execute({ ...baseSignInput, actorId: 'owner-1', actorRole: 'OWNER' })

    const tenantScope = { kind: 'tenant', tenantId: 'tenant-1' }
    expect(repository.findById).toHaveBeenNthCalledWith(1, 'contract-1', tenantScope)
    expect(repository.findById).toHaveBeenNthCalledWith(2, 'contract-1', tenantScope)
    expect(repository.signParty).toHaveBeenCalledTimes(2)
  })

  it('throws ContractPartyNotFoundError when the party does not belong to the contract', async () => {
    const repository = createRepository()
    const useCase = new SignContractPartyUseCase(repository)

    await expect(useCase.execute({ ...baseSignInput, partyId: 'party-unknown' })).rejects.toThrow(
      ContractPartyNotFoundError,
    )
  })

  it('throws ContractPartyAlreadySignedError when the party has already signed', async () => {
    const repository = createRepository()
    const useCase = new SignContractPartyUseCase(repository)

    await expect(useCase.execute({ ...baseSignInput, partyId: 'party-tenant' })).rejects.toThrow(
      ContractPartyAlreadySignedError,
    )
  })

  it('signs the pending party and returns the updated contract', async () => {
    const repository = createRepository()
    const useCase = new SignContractPartyUseCase(repository)

    const result = await useCase.execute(baseSignInput)

    expect(repository.signParty).toHaveBeenCalledWith(
      'tenant-1',
      'contract-1',
      'party-owner',
      'agent-1',
      { documentId: 'proof-1', clientIp: null, userAgent: 'Contracts unit test' },
      { responsibleId: 'agent-1' },
    )
    expect(result.status).toBe('ACTIVE')
  })
})
