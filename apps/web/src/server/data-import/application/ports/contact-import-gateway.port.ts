import type { ContactImportRequest } from '../../types/contact-import'
import type { ImportRowOutcome } from '../../types/import-result'

export interface ContactImportGateway {
  importContact(request: ContactImportRequest): Promise<Exclude<ImportRowOutcome, 'failed'>>
}
