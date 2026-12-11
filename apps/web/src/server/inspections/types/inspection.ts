export type InspectionKind = 'ENTRY' | 'EXIT'
export type InspectionStatus = 'DRAFT' | 'COMPLETED'
export type InspectionItemCondition = 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR' | 'DAMAGED'
export type InspectionPartyRole = 'LANDLORD' | 'RENTER'

export interface InspectionPhoto {
  id: string
  objectKey: string
  contentType: string
  sizeBytes: number
}

export interface InspectionItem {
  id: string
  room: string
  name: string
  condition: InspectionItemCondition
  notes: string | null
  position: number
  photos: InspectionPhoto[]
}

export interface InspectionAcknowledgement {
  userId: string
  role: InspectionPartyRole
  agreed: boolean
  comment: string | null
  acknowledgedAt: Date
}

export interface Inspection {
  id: string
  tenantId: string
  contractId: string
  kind: InspectionKind
  status: InspectionStatus
  notes: string | null
  completedAt: Date | null
  reportDocumentId: string | null
  createdAt: Date
  items: InspectionItem[]
  acknowledgements: InspectionAcknowledgement[]
}

export interface InspectionDifference {
  room: string
  name: string
  kind: 'WORSENED' | 'IMPROVED' | 'NEW' | 'MISSING'
  entryCondition: InspectionItemCondition | null
  exitCondition: InspectionItemCondition | null
  entryNotes: string | null
  exitNotes: string | null
}

export interface InspectionActor {
  actorTenantId: string
  actorId: string
  actorRole: import('@server/auth/domain/user.entity').UserRole
}

export interface InspectionItemData {
  room: string
  name: string
  condition: InspectionItemCondition
  notes: string | null
}
