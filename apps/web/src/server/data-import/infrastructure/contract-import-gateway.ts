import { importActiveContract } from '@server/contracts/public/contract-import'
import type { ContractImportGateway } from '../application/ports/contract-import-gateway.port'
import type { ContractImportRequest } from '../types/contract-import'

export class ModulesContractImportGateway implements ContractImportGateway {
  importContract({ contract, propertyId, ...actor }: ContractImportRequest): Promise<string> {
    return importActiveContract({
      ...actor,
      propertyId,
      amount: contract.amount,
      type: contract.type,
      dueDay: contract.dueDay,
      startDate: new Date(contract.startDate),
      endDate: new Date(contract.endDate),
      adjustmentIndex: contract.adjustmentIndex,
      guaranteeType: contract.guaranteeType,
      notes: contract.notes,
      owner: contract.owner,
      tenant: contract.tenant,
      guarantor: contract.guarantor,
    })
  }
}
