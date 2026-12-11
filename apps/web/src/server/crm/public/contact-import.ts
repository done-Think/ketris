import { prisma } from '@server/db/prisma'
import { crmContainer } from '../container'
import { ContactEmailAlreadyExistsError } from '../domain/errors'
import { PrismaContactRepository } from '../infrastructure/prisma-contact.repository'
import type { CreateContactInput } from '../types/create-contact.use-case.types'
import type { CrmScope } from '../types/prisma'

export async function importCrmContact(input: CreateContactInput): Promise<'created' | 'existing'> {
  try {
    await crmContainer.createContactUseCase.execute(input)
    return 'created'
  } catch (error) {
    if (error instanceof ContactEmailAlreadyExistsError) return 'existing'
    throw error
  }
}

export async function findCrmContactIdByEmail(scope: CrmScope, email: string) {
  const contact = await new PrismaContactRepository(prisma, scope).findByEmail(
    scope.actorTenantId,
    email,
  )
  return contact && !contact.archivedAt ? contact.id : null
}
