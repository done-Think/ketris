import { createHash } from 'node:crypto'
import {
  resolveContractManageScope,
  resolveContractReadScope,
} from '../../domain/contract-access-rules'
import { contractDocumentObjectKey } from '../../domain/contract-document'
import { ContractNotFoundError } from '../../domain/errors'
import type { ContractPartyRole, ContractStatus } from '../../types/contract'
import type { ContractMutationActor } from '../../types/workflow'
import type { ContractDocumentRepository } from '../ports/contract-document-repository.port'
import type {
  ContractDocumentIds,
  ContractDocumentStorage,
} from '../ports/contract-document-storage.port'
import type { ContractRepository } from '../ports/contract-repository.port'

export interface ContractInspectionContext {
  id: string
  tenantId: string
  code: string
  status: ContractStatus
  propertyTitle: string
  startDate: Date
  endDate: Date
  /** Users registered as parties of the contract, with their role in it. */
  parties: { userId: string; role: ContractPartyRole }[]
  /** Whether the actor is allowed to run inspections: agency managers and the responsible agent. */
  canManage: boolean
}

/**
 * What the inspections module needs to know about a contract, read with the same access rules as
 * the contract itself, so a tenant or owner only reaches inspections of their own contracts.
 */
export class GetContractInspectionContextUseCase {
  constructor(private readonly contracts: ContractRepository) {}

  async execute(input: ContractMutationActor): Promise<ContractInspectionContext> {
    const scope = resolveContractReadScope(input.actorTenantId, input.actorId, input.actorRole)
    const contract = await this.contracts.findById(input.contractId, scope)
    if (!contract) throw new ContractNotFoundError()
    let canManage = true
    try {
      const manage = resolveContractManageScope(input.actorId, input.actorRole)
      if (manage.responsibleId) {
        const owned = await this.contracts.findById(input.contractId, {
          kind: 'tenant',
          tenantId: input.actorTenantId,
          ...manage,
        })
        canManage = Boolean(owned)
      }
    } catch {
      canManage = false
    }
    return {
      id: contract.id,
      tenantId: contract.tenantId,
      code: contract.code,
      status: contract.status,
      propertyTitle: contract.property.title,
      startDate: contract.startDate,
      endDate: contract.endDate,
      parties: contract.parties.flatMap((party) =>
        party.userId ? [{ userId: party.userId, role: party.role }] : [],
      ),
      canManage,
    }
  }
}

export interface AttachContractPdfInput extends ContractMutationActor {
  name: string
  bytes: Uint8Array
}

/** Attaches a PDF the platform generated (such as an inspection report) to the contract. */
export class AttachContractPdfUseCase {
  constructor(
    private readonly contracts: ContractRepository,
    private readonly documents: ContractDocumentRepository,
    private readonly storage: ContractDocumentStorage,
    private readonly ids: ContractDocumentIds,
  ) {}

  async execute(input: AttachContractPdfInput) {
    const permission = resolveContractManageScope(input.actorId, input.actorRole)
    const scope = { kind: 'tenant' as const, tenantId: input.actorTenantId, ...permission }
    const contract = await this.contracts.findById(input.contractId, scope)
    if (!contract) throw new ContractNotFoundError()
    const sha256 = createHash('sha256').update(input.bytes).digest('hex')
    const descriptor = {
      id: this.ids.generate(),
      tenantId: contract.tenantId,
      contractId: contract.id,
      actorId: input.actorId,
      name: input.name,
      size: input.bytes.byteLength,
      sha256,
      dataRevision: contract.dataRevision,
    }
    await this.storage.put(contractDocumentObjectKey(descriptor), input.bytes, sha256)
    return this.documents.create(descriptor, {
      tenantId: input.actorTenantId,
      actorId: input.actorId,
      ...permission,
    })
  }
}
