import { prisma } from '@server/db/prisma'
import { uniqueViolation } from '@server/shared/prisma-unique-violation'
import type { ImportRecordRepository } from '../application/ports/import-record-repository.port'
import type { ImportRecordKind, ImportRecordReservation } from '../types/import-record'

export class PrismaImportRecordRepository implements ImportRecordRepository {
  async reserve(reservation: ImportRecordReservation): Promise<string | null> {
    try {
      const record = await prisma.importRecord.create({
        data: { ...reservation, entityId: '' },
        select: { id: true },
      })
      return record.id
    } catch (error) {
      if (uniqueViolation(error) !== null) return null
      throw error
    }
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
