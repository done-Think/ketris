export type ImportRecordKind = 'PROPERTY' | 'CONTRACT'

export interface ImportRecordReservation {
  tenantId: string
  kind: ImportRecordKind
  externalKey: string
  createdById: string
}
