import type { z } from 'zod'
import type {
  acknowledgeInspectionRequestSchema,
  completeInspectionResponseSchema,
  contractInspectionsResponseSchema,
  createInspectionRequestSchema,
  inspectionDifferenceSchema,
  inspectionItemConditionSchema,
  inspectionItemRequestSchema,
  inspectionItemSchema,
  inspectionKindSchema,
  inspectionPhotoSchema,
  inspectionSchema,
  inspectionStatusSchema,
  updateInspectionRequestSchema,
} from '../schemas/inspection.schema'

export type InspectionKindDTO = z.infer<typeof inspectionKindSchema>
export type InspectionStatusDTO = z.infer<typeof inspectionStatusSchema>
export type InspectionItemConditionDTO = z.infer<typeof inspectionItemConditionSchema>
export type InspectionPhotoDTO = z.infer<typeof inspectionPhotoSchema>
export type InspectionItemDTO = z.infer<typeof inspectionItemSchema>
export type InspectionDTO = z.infer<typeof inspectionSchema>
export type InspectionDifferenceDTO = z.infer<typeof inspectionDifferenceSchema>
export type ContractInspectionsResponseDTO = z.infer<typeof contractInspectionsResponseSchema>
export type CreateInspectionRequestDTO = z.input<typeof createInspectionRequestSchema>
export type UpdateInspectionRequestDTO = z.input<typeof updateInspectionRequestSchema>
export type InspectionItemRequestDTO = z.input<typeof inspectionItemRequestSchema>
export type AcknowledgeInspectionRequestDTO = z.input<typeof acknowledgeInspectionRequestSchema>
export type CompleteInspectionResponseDTO = z.infer<typeof completeInspectionResponseSchema>
