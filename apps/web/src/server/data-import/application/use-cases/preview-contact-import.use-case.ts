import { contactImportColumns } from '@shared/contracts/imports/contact-import-columns'
import { spreadsheetColumns } from '../../config/spreadsheet-labels'
import { assertCanImportSpreadsheets } from '../../domain/import-access'
import { contactImportSheetSchema } from '../../schemas/contact-import.schema'
import type { ContactImportData } from '../../types/contact-import'
import type { ImportPreviewRow, SpreadsheetPreviewInput } from '../../types/import-result'
import { previewSpreadsheetRows } from '../preview-spreadsheet-rows'

const columns = spreadsheetColumns('contacts', contactImportColumns)

export class PreviewContactImportUseCase {
  async execute(input: SpreadsheetPreviewInput): Promise<ImportPreviewRow<ContactImportData>[]> {
    assertCanImportSpreadsheets(input.actorRole)
    return previewSpreadsheetRows(
      input.body,
      columns,
      contactImportSheetSchema,
      { key: 'email', value: (contact) => contact.email },
      ['name', 'email'],
      input.locale,
    )
  }
}
