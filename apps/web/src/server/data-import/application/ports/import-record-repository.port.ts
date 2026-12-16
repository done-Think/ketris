import type { ImportRecordClaim, ImportRecordReservation } from '../../types/import-record'

export interface ImportRecordRepository {
  reserve(reservation: ImportRecordReservation): Promise<ImportRecordClaim>
  link(tenantId: string, id: string, entityId: string): Promise<void>
  release(tenantId: string, id: string): Promise<void>
}
