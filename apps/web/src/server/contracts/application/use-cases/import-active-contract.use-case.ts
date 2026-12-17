import { isAgencyManager } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'
import { GuarantorPartyRequiredError } from '../../domain/errors'
import type { ImportActiveContractInput } from '../../types/use-case-inputs'
import type { ImportedContractRepository } from '../ports/imported-contract-repository.port'

export class ImportActiveContractUseCase {
  constructor(private readonly contracts: ImportedContractRepository) {}

  async execute(input: ImportActiveContractInput): Promise<string> {
    if (!isAgencyManager(input.actorRole)) throw new ForbiddenError()
    if (input.guaranteeType === 'GUARANTOR' && !input.guarantor)
      throw new GuarantorPartyRequiredError()

    return this.contracts.createActive({
      tenantId: input.actorTenantId,
      actorId: input.actorId,
      propertyId: input.propertyId,
      amount: input.amount,
      type: input.type,
      dueDay: input.dueDay,
      startDate: input.startDate,
      endDate: input.endDate,
      adjustmentIndex: input.adjustmentIndex,
      guaranteeType: input.guaranteeType,
      notes: input.notes,
      owner: input.owner,
      tenant: input.tenant,
      guarantor: input.guarantor,
    })
  }
}
