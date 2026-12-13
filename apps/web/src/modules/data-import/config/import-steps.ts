import { contactImportColumns } from '@shared/contracts/imports/contact-import-columns'
import { contractImportColumns } from '@shared/contracts/imports/contract-import-columns'
import { propertyImportColumns } from '@shared/contracts/imports/property-import-columns'
import { spreadsheetMaxBytes } from '@shared/contracts/imports/spreadsheet-limits'
import type { ImportKind } from '../types/data-import'

export const importKinds = ['contacts', 'properties', 'contracts'] as const

export const importTabId = (kind: ImportKind) => `import-tab-${kind}`
export const importPanelId = (kind: ImportKind) => `import-panel-${kind}`

export const importColumnsByKind = {
  contacts: contactImportColumns,
  properties: propertyImportColumns,
  contracts: contractImportColumns,
}

export const importSpreadsheetMaxMb = spreadsheetMaxBytes / (1024 * 1024)

export const importSpreadsheetAccept = {
  'text/csv': ['.csv'],
  'application/vnd.ms-excel': ['.csv'],
}

export const importPreviewErrorCodes = [
  'SPREADSHEET_EMPTY',
  'SPREADSHEET_MALFORMED',
  'SPREADSHEET_FORMAT_UNSUPPORTED',
  'SPREADSHEET_TOO_MANY_ROWS',
  'SPREADSHEET_COLUMNS_MISSING',
  'UPLOAD_TOO_LARGE',
] as const

export const importPreviewPageSizes = [25, 50, 100]
