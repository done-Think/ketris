import type { z } from 'zod'

import type { UserRole } from '@server/auth/domain/user.entity'
import type {
  contactImportDataSchema,
  contactImportRowSchema,
} from '../schemas/contact-import.schema'

export type ContactImportData = z.infer<typeof contactImportDataSchema>

export type ContactImportRow = z.infer<typeof contactImportRowSchema>

export interface ContactImportRequest {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
  contact: ContactImportData
}
