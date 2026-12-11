import { importCrmContact } from '@server/crm/public/contact-import'
import type { ContactImportGateway } from '../application/ports/contact-import-gateway.port'
import type { ContactImportRequest } from '../types/contact-import'

export class CrmContactImportGateway implements ContactImportGateway {
  importContact({ contact, ...actor }: ContactImportRequest) {
    return importCrmContact({ ...actor, ...contact, avatarUrl: null })
  }
}
