import { ForbiddenError } from '@server/shared/errors'
import { crmContainer } from '../container'
import { ContactEmailAlreadyExistsError } from '../domain/errors'
import type { CreateContactInput } from '../types/create-contact.use-case.types'
import type { FindContactByEmailInput } from '../types/find-contact-by-email.use-case.types'

export async function importCrmContact(input: CreateContactInput): Promise<'created' | 'existing'> {
  try {
    await crmContainer.createContactUseCase.execute(input)
    return 'created'
  } catch (error) {
    if (error instanceof ContactEmailAlreadyExistsError) return 'existing'
    throw error
  }
}

export async function findCrmContactIdByEmail(input: FindContactByEmailInput) {
  try {
    const contact = await crmContainer.findContactByEmailUseCase.execute(input)
    return contact?.id ?? null
  } catch (error) {
    if (error instanceof ForbiddenError) return null
    throw error
  }
}
