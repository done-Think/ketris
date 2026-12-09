import type { SignContractPartyInput } from '../../types/use-case-inputs'
import { resolveContractManageScope } from '../../domain/contract-access-rules'
import {
  ContractNotFoundError,
  ContractPartyAlreadySignedError,
  ContractPartyNotFoundError,
} from '../../domain/errors'
import type { Contract } from '../../domain/contract.entity'
import type { ContractEvents } from '../ports/contract-events.port'
import type { ContractRepository } from '../ports/contract-repository.port'

export class SignContractPartyUseCase {
  constructor(
    private readonly contractRepository: ContractRepository,
    private readonly events?: ContractEvents,
  ) {}

  async execute(input: SignContractPartyInput): Promise<Contract> {
    const scope = resolveContractManageScope(input.actorId, input.actorRole)
    const contract = await this.contractRepository.findById(input.contractId, {
      kind: 'tenant',
      tenantId: input.actorTenantId,
      ...scope,
    })

    if (!contract) {
      throw new ContractNotFoundError()
    }

    const party = contract.parties.find((candidate) => candidate.id === input.partyId)

    if (!party) {
      throw new ContractPartyNotFoundError()
    }

    if (party.signatureStatus === 'SIGNED') {
      throw new ContractPartyAlreadySignedError()
    }

    const signed = await this.contractRepository.signParty(
      input.actorTenantId,
      input.contractId,
      input.partyId,
      input.actorId,
      { documentId: input.documentId, clientIp: input.clientIp, userAgent: input.userAgent },
      scope,
    )
    if (signed.status === 'ACTIVE' && contract.status !== 'ACTIVE')
      await this.events?.activated(signed.id, input.actorId)
    return signed
  }
}
