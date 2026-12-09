import {
  resolveContractManageScope,
  resolveContractReadScope,
} from '../../domain/contract-access-rules'
import { DEFAULT_PENALTY_MONTHS } from '../../domain/contract-lifecycle-rules'
import { ContractNotFoundError } from '../../domain/errors'
import type {
  AmendContractInput,
  ListContractVersionsInput,
  RenewContractInput,
  TerminateContractInput,
} from '../../types/workflow'
import type { ContractWorkflowRepository } from '../ports/contract-workflow-repository.port'

function managedScope(input: {
  actorTenantId: string
  actorId: string
  actorRole: RenewContractInput['actorRole']
}) {
  return {
    tenantId: input.actorTenantId,
    actorId: input.actorId,
    ...resolveContractManageScope(input.actorId, input.actorRole),
  }
}

export class RenewContractUseCase {
  constructor(private readonly repository: ContractWorkflowRepository) {}

  execute(input: RenewContractInput) {
    return this.repository.renew(input.contractId, managedScope(input), {
      endDate: input.endDate,
      amount: input.amount,
      reason: input.reason?.trim() || null,
    })
  }
}

export class AmendContractUseCase {
  constructor(private readonly repository: ContractWorkflowRepository) {}

  execute(input: AmendContractInput) {
    return this.repository.amend(input.contractId, managedScope(input), {
      amount: input.amount,
      effectiveFrom: input.effectiveFrom,
      guaranteeType: input.guaranteeType,
      notes: input.notes?.trim() || null,
      documentId: input.documentId,
      reason: input.reason.trim(),
    })
  }
}

export class TerminateContractUseCase {
  constructor(private readonly repository: ContractWorkflowRepository) {}

  execute(input: TerminateContractInput) {
    return this.repository.terminate(input.contractId, managedScope(input), {
      exitDate: input.exitDate,
      reason: input.reason.trim(),
      penaltyMonths: input.penaltyMonths ?? DEFAULT_PENALTY_MONTHS,
      chargePenalty: input.chargePenalty,
    })
  }
}

export class ListContractVersionsUseCase {
  constructor(private readonly repository: ContractWorkflowRepository) {}

  execute(input: ListContractVersionsInput) {
    if (input.actorRole === 'RENTER') throw new ContractNotFoundError()
    const scope = resolveContractReadScope(input.actorTenantId, input.actorId, input.actorRole)
    return this.repository.versions(input.contractId, scope)
  }
}
