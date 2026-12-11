import type { ImportRecordReservation } from '../types/import-record'
import type { ImportRowOutcome } from '../types/import-result'
import type { ImportRecordRepository } from './ports/import-record-repository.port'

export async function importOnce(
  records: ImportRecordRepository,
  reservation: ImportRecordReservation,
  create: () => Promise<string>,
): Promise<Exclude<ImportRowOutcome, 'failed'>> {
  const recordId = await records.reserve(reservation)
  if (!recordId) return 'existing'
  try {
    await records.link(reservation.tenantId, recordId, await create())
    return 'created'
  } catch (error) {
    await records.release(reservation.tenantId, recordId)
    throw error
  }
}
