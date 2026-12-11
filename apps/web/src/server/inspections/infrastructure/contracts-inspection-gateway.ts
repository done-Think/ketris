import { contractsContainer } from '@server/contracts/public/contracts-container'
import type {
  InspectionContractContext,
  InspectionContractGateway,
} from '../application/ports/inspection-contract-gateway.port'
import type { InspectionActor } from '../types/inspection'

function mutationActor(actor: InspectionActor, contractId: string) {
  return { ...actor, contractId }
}

export class ContractsInspectionGateway implements InspectionContractGateway {
  async context(actor: InspectionActor, contractId: string): Promise<InspectionContractContext> {
    const context = await contractsContainer.getContractInspectionContextUseCase.execute(
      mutationActor(actor, contractId),
    )
    return context
  }

  async attachReport(actor: InspectionActor, contractId: string, name: string, bytes: Uint8Array) {
    const document = await contractsContainer.attachContractPdfUseCase.execute({
      ...mutationActor(actor, contractId),
      name,
      bytes,
    })
    return { id: document.id }
  }
}
