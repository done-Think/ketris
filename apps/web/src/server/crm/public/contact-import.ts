import { crmContainer } from '../container'
import { ContactEmailAlreadyExistsError } from '../domain/errors'
import type { CreateContactInput } from '../types/create-contact.use-case.types'

export async function importCrmContact(input: CreateContactInput): Promise<'created' | 'existing'> {
  try {
    await crmContainer.createContactUseCase.execute(input)
    return 'created'
  } catch (error) {
    if (error instanceof ContactEmailAlreadyExistsError) return 'existing'
    throw error
  }
}
