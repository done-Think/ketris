import { InspectionForbiddenError, InspectionNotFoundError } from '../domain/errors'
import type { Inspection, InspectionActor } from '../types/inspection'
import type {
  InspectionContractContext,
  InspectionContractGateway,
} from './ports/inspection-contract-gateway.port'
import type { InspectionRepository } from './ports/inspection.repository.port'

export interface LoadedInspection {
  inspection: Inspection
  contract: InspectionContractContext
}

/**
 * Loads an inspection through its contract, so reading it needs the same access as reading the
 * contract (a renter or owner only reaches their own), and editing it needs management rights.
 */
export class InspectionAccess {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly contracts: InspectionContractGateway,
  ) {}

  async load(
    actor: InspectionActor,
    inspectionId: string,
    options: { manage: boolean },
  ): Promise<LoadedInspection> {
    const inspection = await this.repository.findById(inspectionId)
    if (!inspection) throw new InspectionNotFoundError()
    const contract = await this.contractFor(actor, inspection.contractId).catch(() => {
      throw new InspectionNotFoundError()
    })
    if (options.manage && !contract.canManage) throw new InspectionForbiddenError()
    return { inspection, contract }
  }

  contractFor(actor: InspectionActor, contractId: string) {
    return this.contracts.context(actor, contractId)
  }
}
