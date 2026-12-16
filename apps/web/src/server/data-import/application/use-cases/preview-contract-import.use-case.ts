import { contractImportColumns } from '@shared/contracts/imports/contract-import-columns'
import { spreadsheetColumns } from '../../config/spreadsheet-labels'
import { assertCanImportSpreadsheets } from '../../domain/import-access'
import { contractImportSheetSchema } from '../../schemas/contract-import.schema'
import type { ContractImportData } from '../../types/contract-import'
import type { ImportPreviewRow, SpreadsheetPreviewInput } from '../../types/import-result'
import { previewSpreadsheetRows } from '../preview-spreadsheet-rows'

const columns = spreadsheetColumns('contracts', contractImportColumns)

export class PreviewContractImportUseCase {
  async execute(input: SpreadsheetPreviewInput): Promise<ImportPreviewRow<ContractImportData>[]> {
    assertCanImportSpreadsheets(input.actorRole)
    return previewSpreadsheetRows(
      input.body,
      columns,
      contractImportSheetSchema(input.locale),
      { key: 'code', value: (contract) => contract.code },
      ['code', 'propertyCode', 'tenantName'],
      input.locale,
    )
  }
}
