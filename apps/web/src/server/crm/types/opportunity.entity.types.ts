import type { CrmPropertySummary } from './property'
import type { $Enums } from '@prisma/client'

export type OpportunityStatus = $Enums.OpportunityStatus

export type GuaranteeType = 'GUARANTOR' | 'DEPOSIT' | 'SURETY_BOND' | 'NONE'

export interface Opportunity {
  accessUserIds?: readonly string[]
  property?: CrmPropertySummary
  id: string
  tenantId: string
  propertyId: string
  responsibleId: string
  responsibleName: string
  contactId: string | null
  leadName: string
  leadEmail: string
  leadPhone: string | null
  proposedValue: number
  contractTermMonths: number | null
  desiredStartDate: Date | null
  guaranteeType: GuaranteeType
  specialConditions: string[]
  notes: string | null
  status: OpportunityStatus
  archivedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface NewOpportunity {
  tenantId: string
  propertyId: string
  responsibleId: string
  contactId?: string | null
  leadName: string
  leadEmail: string
  leadPhone: string | null
  proposedValue: number
  notes: string | null
  contractTermMonths?: number | null
  desiredStartDate?: Date | null
  guaranteeType?: GuaranteeType
  specialConditions?: string[]
  status?: Extract<OpportunityStatus, 'DRAFT' | 'SENT'>
}

export interface OpportunityUpdate {
  contactId?: string | null
  leadName?: string
  leadEmail?: string
  leadPhone?: string | null
  proposedValue?: number
  contractTermMonths?: number | null
  desiredStartDate?: Date | null
  guaranteeType?: GuaranteeType
  specialConditions?: string[]
  notes?: string | null
  status?: OpportunityStatus
}

export interface CreatedOpportunity {
  id: string
  propertyId: string
  status: OpportunityStatus
  createdAt: Date
}
