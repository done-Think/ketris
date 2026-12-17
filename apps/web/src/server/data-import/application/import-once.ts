import { ImportRowInProgressError } from '../domain/errors'
import type { ImportRecordReservation } from '../types/import-record'
import type { ImportRowOutcome } from '../types/import-result'
import type { ImportRecordRepository } from './ports/import-record-repository.port'

export async function importOnce(
  records: ImportRecordRepository,
  reservation: ImportRecordReservation,
  create: () => Promise<string>,
): Promise<Exclude<ImportRowOutcome, 'failed'>> {
  const claim = await records.reserve(reservation)
  if (claim.status === 'linked') return 'existing'
  if (claim.status === 'pending') throw new ImportRowInProgressError()
  try {
    await records.link(reservation.tenantId, claim.id, await create())
    return 'created'
  } catch (error) {
    await records.release(reservation.tenantId, claim.id)
    throw error
  }
}
