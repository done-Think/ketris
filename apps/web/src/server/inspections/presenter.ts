import type { InspectionOverview } from './application/use-cases/inspection.use-cases'
import type { ContractInspectionsResponseDTO } from './types/dto'

export function presentInspectionOverview(
  overview: InspectionOverview,
  photoUrls: Map<string, string>,
): ContractInspectionsResponseDTO {
  return {
    canManage: overview.canManage,
    viewerParticipates: overview.viewerParticipates,
    viewerCanAcknowledge: overview.viewerCanAcknowledge,
    differences: overview.differences,
    inspections: overview.inspections.map((inspection) => ({
      id: inspection.id,
      contractId: inspection.contractId,
      kind: inspection.kind,
      status: inspection.status,
      notes: inspection.notes,
      completedAt: inspection.completedAt?.toISOString() ?? null,
      reportDocumentId: inspection.reportDocumentId,
      createdAt: inspection.createdAt.toISOString(),
      items: inspection.items.map((item) => ({
        id: item.id,
        room: item.room,
        name: item.name,
        condition: item.condition,
        notes: item.notes,
        photos: item.photos.map((photo) => ({
          id: photo.id,
          contentType: photo.contentType,
          sizeBytes: photo.sizeBytes,
          url: photoUrls.get(photo.id) ?? null,
        })),
      })),
      acknowledgements: inspection.acknowledgements.map((entry) => ({
        userId: entry.userId,
        role: entry.role,
        agreed: entry.agreed,
        comment: entry.comment,
        acknowledgedAt: entry.acknowledgedAt.toISOString(),
      })),
      pendingAcknowledgements: overview.pendingAcknowledgements[inspection.id] ?? [],
    })),
  }
}
