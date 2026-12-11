import type { ImportRecordKind, ImportRecordReservation } from '../../types/import-record'

export interface ImportRecordRepository {
  reserve(reservation: ImportRecordReservation): Promise<string | null>
  link(tenantId: string, id: string, entityId: string): Promise<void>
  release(tenantId: string, id: string): Promise<void>
  findEntityId(
    tenantId: string,
    kind: ImportRecordKind,
    externalKey: string,
  ): Promise<string | null>
}
