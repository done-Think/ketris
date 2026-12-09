import '@server/openapi/zod-extend'
import { z } from 'zod'

export const inspectionKindSchema = z.enum(['ENTRY', 'EXIT']).openapi('InspectionKind')
export const inspectionStatusSchema = z.enum(['DRAFT', 'COMPLETED']).openapi('InspectionStatus')
export const inspectionItemConditionSchema = z
  .enum(['EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'DAMAGED'])
  .openapi('InspectionItemCondition')
const inspectionPartyRoleSchema = z.enum(['LANDLORD', 'RENTER']).openapi('InspectionPartyRole')

export const inspectionPhotoSchema = z
  .object({
    id: z.string(),
    contentType: z.string(),
    sizeBytes: z.number().int(),
    url: z.string().nullable().openapi({ description: 'Link temporário para exibir a foto.' }),
  })
  .openapi('InspectionPhoto')

export const inspectionItemSchema = z
  .object({
    id: z.string(),
    room: z.string(),
    name: z.string(),
    condition: inspectionItemConditionSchema,
    notes: z.string().nullable(),
    photos: z.array(inspectionPhotoSchema),
  })
  .openapi('InspectionItem')

export const inspectionAcknowledgementSchema = z
  .object({
    userId: z.string(),
    role: inspectionPartyRoleSchema,
    agreed: z.boolean(),
    comment: z.string().nullable(),
    acknowledgedAt: z.string(),
  })
  .openapi('InspectionAcknowledgement')

export const inspectionSchema = z
  .object({
    id: z.string(),
    contractId: z.string(),
    kind: inspectionKindSchema,
    status: inspectionStatusSchema,
    notes: z.string().nullable(),
    completedAt: z.string().nullable(),
    reportDocumentId: z.string().nullable(),
    createdAt: z.string(),
    items: z.array(inspectionItemSchema),
    acknowledgements: z.array(inspectionAcknowledgementSchema),
    pendingAcknowledgements: z.array(inspectionPartyRoleSchema),
  })
  .openapi('Inspection')

export const inspectionDifferenceSchema = z
  .object({
    room: z.string(),
    name: z.string(),
    kind: z.enum(['WORSENED', 'IMPROVED', 'NEW', 'MISSING']),
    entryCondition: inspectionItemConditionSchema.nullable(),
    exitCondition: inspectionItemConditionSchema.nullable(),
    entryNotes: z.string().nullable(),
    exitNotes: z.string().nullable(),
  })
  .openapi('InspectionDifference')

export const contractInspectionsResponseSchema = z
  .object({
    canManage: z.boolean(),
    viewerParticipates: z.boolean(),
    viewerCanAcknowledge: z.array(z.string()),
    inspections: z.array(inspectionSchema),
    differences: z.array(inspectionDifferenceSchema).nullable(),
  })
  .openapi('ContractInspectionsResponse')

export const contractIdParamsSchema = z
  .object({ id: z.string() })
  .openapi('InspectionContractParams')
export const inspectionIdParamsSchema = z.object({ id: z.string() }).openapi('InspectionIdParams')
export const inspectionItemParamsSchema = z
  .object({ id: z.string(), itemId: z.string() })
  .openapi('InspectionItemParams')
export const inspectionPhotoParamsSchema = z
  .object({ id: z.string(), itemId: z.string(), photoId: z.string() })
  .openapi('InspectionPhotoParams')

export const createInspectionRequestSchema = z
  .object({ kind: inspectionKindSchema, notes: z.string().trim().max(2000).nullish() })
  .strict()
  .openapi('CreateInspectionRequest')

export const updateInspectionRequestSchema = z
  .object({ notes: z.string().trim().max(2000).nullable() })
  .strict()
  .openapi('UpdateInspectionRequest')

export const inspectionItemRequestSchema = z
  .object({
    room: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(120),
    condition: inspectionItemConditionSchema,
    notes: z.string().trim().max(1000).nullish(),
  })
  .strict()
  .openapi('InspectionItemRequest')

export const acknowledgeInspectionRequestSchema = z
  .object({ agreed: z.boolean(), comment: z.string().trim().max(1000).nullish() })
  .strict()
  .openapi('AcknowledgeInspectionRequest')

export const completeInspectionResponseSchema = z
  .object({ reportDocumentId: z.string() })
  .openapi('CompleteInspectionResponse')
