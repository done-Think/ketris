import { prisma } from '@server/db/prisma'
import type { Prisma } from '@prisma/client'
import type { InspectionRepository } from '../application/ports/inspection.repository.port'
import type {
  Inspection,
  InspectionItemData,
  InspectionKind,
  InspectionPhoto,
} from '../types/inspection'

const include = {
  items: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], include: { photos: true } },
  acknowledgements: { orderBy: { acknowledgedAt: 'asc' } },
} satisfies Prisma.InspectionInclude

type Row = Prisma.InspectionGetPayload<{ include: typeof include }>

function toInspection(row: Row): Inspection {
  return {
    id: row.id,
    tenantId: row.tenantId,
    contractId: row.contractId,
    kind: row.kind,
    status: row.status,
    notes: row.notes,
    completedAt: row.completedAt,
    reportDocumentId: row.reportDocumentId,
    createdAt: row.createdAt,
    items: row.items.map((item) => ({
      id: item.id,
      room: item.room,
      name: item.name,
      condition: item.condition,
      notes: item.notes,
      position: item.position,
      photos: item.photos.map((photo) => ({
        id: photo.id,
        objectKey: photo.objectKey,
        contentType: photo.contentType,
        sizeBytes: photo.sizeBytes,
      })),
    })),
    acknowledgements: row.acknowledgements.flatMap((entry) =>
      entry.role === 'GUARANTOR'
        ? []
        : [
            {
              userId: entry.userId,
              role: entry.role,
              agreed: entry.agreed,
              comment: entry.comment,
              acknowledgedAt: entry.acknowledgedAt,
            },
          ],
    ),
  }
}

export class PrismaInspectionRepository implements InspectionRepository {
  async listByContract(contractId: string) {
    const rows = await prisma.inspection.findMany({
      where: { contractId },
      include,
      orderBy: { createdAt: 'asc' },
    })
    return rows.map(toInspection)
  }

  async findById(inspectionId: string) {
    const row = await prisma.inspection.findFirst({
      where: { id: inspectionId },
      include,
    })
    return row ? toInspection(row) : null
  }

  async create(input: {
    tenantId: string
    contractId: string
    kind: InspectionKind
    notes: string | null
    createdById: string
  }) {
    return toInspection(await prisma.inspection.create({ data: input, include }))
  }

  async updateNotes(inspectionId: string, notes: string | null) {
    await prisma.inspection.update({ where: { id: inspectionId }, data: { notes } })
  }

  async addItem(inspectionId: string, data: InspectionItemData) {
    const position = await prisma.inspectionItem.count({ where: { inspectionId } })
    const row = await prisma.inspectionItem.create({
      data: { ...data, inspectionId, position },
      include: { photos: true },
    })
    return {
      id: row.id,
      room: row.room,
      name: row.name,
      condition: row.condition,
      notes: row.notes,
      position: row.position,
      photos: [],
    }
  }

  async updateItem(itemId: string, data: InspectionItemData) {
    await prisma.inspectionItem.update({ where: { id: itemId }, data })
  }

  async removeItem(itemId: string) {
    await prisma.inspectionItem.delete({ where: { id: itemId } })
  }

  async addPhoto(itemId: string, photo: Omit<InspectionPhoto, 'id'>) {
    const row = await prisma.inspectionPhoto.create({ data: { ...photo, itemId } })
    return {
      id: row.id,
      objectKey: row.objectKey,
      contentType: row.contentType,
      sizeBytes: row.sizeBytes,
    }
  }

  async removePhoto(photoId: string) {
    await prisma.inspectionPhoto.delete({ where: { id: photoId } })
  }

  async complete(inspectionId: string, reportDocumentId: string | null, at: Date) {
    await prisma.inspection.update({
      where: { id: inspectionId },
      data: { status: 'COMPLETED', completedAt: at, reportDocumentId },
    })
  }

  async acknowledge(
    inspectionId: string,
    entry: { userId: string; role: 'LANDLORD' | 'RENTER'; agreed: boolean; comment: string | null },
  ) {
    await prisma.inspectionAcknowledgement.create({ data: { ...entry, inspectionId } })
  }
}
