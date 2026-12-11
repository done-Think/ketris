import { BaseService } from '@shared/lib/api/base-service'
import type {
  AcknowledgeInspectionPayload,
  CompleteInspectionResponse,
  ContractInspectionsResponse,
  CreateInspectionPayload,
  InspectionItem,
  InspectionItemPayload,
  InspectionPhoto,
} from '../types/inspection'

export class InspectionsService extends BaseService {
  list(contractId: string): Promise<ContractInspectionsResponse> {
    return this.http.get(`/contracts/${contractId}/inspections`)
  }

  create(contractId: string, payload: CreateInspectionPayload): Promise<{ id: string }> {
    return this.http.post(`/contracts/${contractId}/inspections`, payload)
  }

  addItem(inspectionId: string, payload: InspectionItemPayload): Promise<InspectionItem> {
    return this.http.post(`/inspections/${inspectionId}/items`, payload)
  }

  updateItem(inspectionId: string, itemId: string, payload: InspectionItemPayload): Promise<void> {
    return this.http.patch(`/inspections/${inspectionId}/items/${itemId}`, payload)
  }

  removeItem(inspectionId: string, itemId: string): Promise<void> {
    return this.http.delete(`/inspections/${inspectionId}/items/${itemId}`)
  }

  addPhoto(inspectionId: string, itemId: string, file: File): Promise<InspectionPhoto> {
    const formData = new FormData()
    formData.append('file', file)
    return this.http.post(`/inspections/${inspectionId}/items/${itemId}/photos`, formData, {
      headers: { 'Content-Type': undefined },
    })
  }

  removePhoto(inspectionId: string, itemId: string, photoId: string): Promise<void> {
    return this.http.delete(`/inspections/${inspectionId}/items/${itemId}/photos/${photoId}`)
  }

  complete(inspectionId: string): Promise<CompleteInspectionResponse> {
    return this.http.post(`/inspections/${inspectionId}/completion`)
  }

  acknowledge(inspectionId: string, payload: AcknowledgeInspectionPayload): Promise<void> {
    return this.http.post(`/inspections/${inspectionId}/acknowledgement`, payload)
  }
}

export const inspectionsService = new InspectionsService()
