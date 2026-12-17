import type { UserRole } from '@server/auth/domain/user.entity'
import type { Contact } from '../domain/contact.entity'

export interface FindContactByEmailInput {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
  email: string
}

export type FindContactByEmailOutput = Contact | null
