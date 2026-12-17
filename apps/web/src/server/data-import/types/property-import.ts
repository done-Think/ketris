import type { z } from 'zod'

import type { UserRole } from '@server/auth/domain/user.entity'
import type {
  propertyImportDataSchema,
  propertyImportRowSchema,
} from '../schemas/property-import.schema'

export type PropertyImportData = z.infer<typeof propertyImportDataSchema>

export type PropertyImportRow = z.infer<typeof propertyImportRowSchema>

export interface PropertyImportRequest {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
  property: PropertyImportData
}
