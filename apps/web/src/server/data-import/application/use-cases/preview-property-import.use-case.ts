import { propertyImportColumns } from '@shared/contracts/imports/property-import-columns'
import { spreadsheetColumns } from '../../config/spreadsheet-labels'
import { assertCanImportSpreadsheets } from '../../domain/import-access'
import { propertyImportSheetSchema } from '../../schemas/property-import.schema'
import type { ImportPreviewRow, SpreadsheetPreviewInput } from '../../types/import-result'
import type { PropertyImportData } from '../../types/property-import'
import { previewSpreadsheetRows } from '../preview-spreadsheet-rows'

const columns = spreadsheetColumns('properties', propertyImportColumns)

export class PreviewPropertyImportUseCase {
  async execute(input: SpreadsheetPreviewInput): Promise<ImportPreviewRow<PropertyImportData>[]> {
    assertCanImportSpreadsheets(input.actorRole)
    return previewSpreadsheetRows(
      input.body,
      columns,
      propertyImportSheetSchema(input.locale),
      { key: 'code', value: (property) => property.code },
      ['code', 'title'],
      input.locale,
    )
  }
}
