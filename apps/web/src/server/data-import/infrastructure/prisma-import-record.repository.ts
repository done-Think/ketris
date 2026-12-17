import { prisma } from '@server/db/prisma'
import { uniqueViolation } from '@server/shared/prisma-unique-violation'
import type { ImportRecordRepository } from '../application/ports/import-record-repository.port'
import { importReservationTimeoutMs } from '../config/import-reservation'
import type {
  ImportRecordClaim,
  ImportRecordKind,
  ImportRecordReservation,
} from '../types/import-record'

export class PrismaImportRecordRepository implements ImportRecordRepository {
  async reserve(reservation: ImportRecordReservation): Promise<ImportRecordClaim> {
    try {
      const record = await prisma.importRecord.create({
        data: { ...reservation, entityId: '' },
        select: { id: true },
      })
      return { status: 'reserved', id: record.id }
    } catch (error) {
      if (uniqueViolation(error) === null) throw error
    }
    const key = {
      tenantId: reservation.tenantId,
      kind: reservation.kind,
      externalKey: reservation.externalKey,
    }
    const now = new Date()
    const retaken = await prisma.importRecord.updateMany({
      where: {
        ...key,
        entityId: '',
        updatedAt: { lt: new Date(now.getTime() - importReservationTimeoutMs) },
      },
      data: { createdById: reservation.createdById, updatedAt: now },
    })
    const record = await prisma.importRecord.findUnique({
      where: { tenantId_kind_externalKey: key },
      select: { id: true, entityId: true },
    })
    if (!record) return { status: 'pending' }
    if (retaken.count > 0) return { status: 'reserved', id: record.id }
    return record.entityId ? { status: 'linked' } : { status: 'pending' }
  }

  async link(tenantId: string, id: string, entityId: string): Promise<void> {
    await prisma.importRecord.updateMany({ where: { id, tenantId }, data: { entityId } })
  }

  async release(tenantId: string, id: string): Promise<void> {
    await prisma.importRecord.deleteMany({ where: { id, tenantId } })
  }

  async findEntityId(
    tenantId: string,
    kind: ImportRecordKind,
    externalKey: string,
  ): Promise<string | null> {
    const record = await prisma.importRecord.findFirst({
      where: { tenantId, kind, externalKey, entityId: { not: '' } },
      select: { entityId: true },
    })
    return record?.entityId ?? null
  }
}
