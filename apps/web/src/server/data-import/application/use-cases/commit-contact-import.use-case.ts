import { assertCanImportSpreadsheets } from '../../domain/import-access'
import type { ContactImportRow } from '../../types/contact-import'
import type { ImportCommitInput, ImportCommitResult } from '../../types/import-result'
import { commitImportRows } from '../commit-import-rows'
import type { ContactImportGateway } from '../ports/contact-import-gateway.port'

export class CommitContactImportUseCase {
  constructor(private readonly contacts: ContactImportGateway) {}

  async execute(input: ImportCommitInput<ContactImportRow>): Promise<ImportCommitResult[]> {
    assertCanImportSpreadsheets(input.actorRole)
    return commitImportRows(input.rows, (row) =>
      this.contacts.importContact({
        actorTenantId: input.actorTenantId,
        actorId: input.actorId,
        actorRole: input.actorRole,
        contact: {
          name: row.name,
          email: row.email,
          phone: row.phone,
          type: row.type,
          notes: row.notes,
        },
      }),
    )
  }
}
