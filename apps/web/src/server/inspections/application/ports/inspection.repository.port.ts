import type {
  Inspection,
  InspectionAcknowledgement,
  InspectionItem,
  InspectionItemData,
  InspectionKind,
  InspectionPhoto,
} from '../../types/inspection'

export interface InspectionRepository {
  listByContract(contractId: string): Promise<Inspection[]>
  findById(inspectionId: string): Promise<Inspection | null>
  create(input: {
    tenantId: string
    contractId: string
    kind: InspectionKind
    notes: string | null
    createdById: string
  }): Promise<Inspection>
  updateNotes(inspectionId: string, notes: string | null): Promise<void>
  addItem(inspectionId: string, data: InspectionItemData): Promise<InspectionItem>
  updateItem(itemId: string, data: InspectionItemData): Promise<void>
  removeItem(itemId: string): Promise<void>
  addPhoto(itemId: string, photo: Omit<InspectionPhoto, 'id'>): Promise<InspectionPhoto>
  removePhoto(photoId: string): Promise<void>
  complete(inspectionId: string, reportDocumentId: string | null, at: Date): Promise<void>
  acknowledge(
    inspectionId: string,
    entry: Omit<InspectionAcknowledgement, 'acknowledgedAt'>,
  ): Promise<void>
}
