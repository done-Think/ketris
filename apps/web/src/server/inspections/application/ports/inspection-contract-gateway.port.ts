import type { InspectionActor } from '../../types/inspection'

export interface InspectionContractContext {
  id: string
  tenantId: string
  code: string
  status: string
  propertyTitle: string
  parties: { userId: string; role: 'LANDLORD' | 'RENTER' | 'GUARANTOR' }[]
  canManage: boolean
}

export interface InspectionContractGateway {
  context(actor: InspectionActor, contractId: string): Promise<InspectionContractContext>
  attachReport(
    actor: InspectionActor,
    contractId: string,
    name: string,
    bytes: Uint8Array,
  ): Promise<{ id: string }>
}
