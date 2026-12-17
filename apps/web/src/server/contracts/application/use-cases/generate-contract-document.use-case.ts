import { createHash } from 'node:crypto'
import { resolveContractManageScope } from '../../domain/contract-access-rules'
import { ContractNotFoundError } from '../../domain/errors'
import { assertContractEditable } from '../../domain/contract-workflow-rules'
import { contractDocumentObjectKey } from '../../domain/contract-document'
import { buildContractTemplate } from '../../domain/contract-template'
import type { ContractReadScope } from '../../types/contract-entity'
import type { ContractMutationActor } from '../../types/workflow'
import type { ContractRepository } from '../ports/contract-repository.port'
import type { ContractDocumentRepository } from '../ports/contract-document-repository.port'
import type {
  ContractDocumentIds,
  ContractDocumentStorage,
} from '../ports/contract-document-storage.port'
import type { ContractPdfRenderer } from '../ports/contract-pdf-renderer.port'
import type { ContractLateFeeDefaults } from '../ports/contract-late-fee-defaults.port'

/**
 * Generates the standard lease PDF from the registered data and stores it as a new document
 * version tied to the current contract revision, so editing the contract and generating again
 * leaves the earlier versions as history.
 */
export class GenerateContractDocumentUseCase {
  constructor(
    private readonly contracts: ContractRepository,
    private readonly documents: ContractDocumentRepository,
    private readonly storage: ContractDocumentStorage,
    private readonly renderer: ContractPdfRenderer,
    private readonly ids: ContractDocumentIds,
    private readonly lateFeeDefaults: ContractLateFeeDefaults,
  ) {}

  async execute(input: ContractMutationActor) {
    const permission = resolveContractManageScope(input.actorId, input.actorRole)
    const scope: ContractReadScope = {
      kind: 'tenant',
      tenantId: input.actorTenantId,
      ...permission,
    }
    const contract = await this.contracts.findById(input.contractId, scope)
    if (!contract) throw new ContractNotFoundError()
    assertContractEditable(contract)

    const accountRates = await this.lateFeeDefaults.find(contract.tenantId)
    const bytes = await this.renderer.render(buildContractTemplate(contract, accountRates))
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const prefix = `contrato-${contract.code}-v`
    const version =
      contract.documents.filter((document) => document.name.startsWith(prefix)).length + 1
    const descriptor = {
      id: this.ids.generate(),
      tenantId: contract.tenantId,
      contractId: contract.id,
      actorId: input.actorId,
      name: `${prefix}${version}.pdf`,
      size: bytes.byteLength,
      sha256,
      dataRevision: contract.dataRevision,
    }
    await this.storage.put(contractDocumentObjectKey(descriptor), bytes, sha256)
    return this.documents.create(descriptor, {
      tenantId: input.actorTenantId,
      actorId: input.actorId,
      ...permission,
    })
  }
}
