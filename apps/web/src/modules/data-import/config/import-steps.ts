import { contactImportColumns } from '@shared/contracts/imports/contact-import-columns'
import { contractImportColumns } from '@shared/contracts/imports/contract-import-columns'
import { propertyImportColumns } from '@shared/contracts/imports/property-import-columns'
import { spreadsheetMaxBytes } from '@shared/contracts/imports/spreadsheet-limits'
import type { queryDomainKeys } from '@shared/config/query-domains'
import type { ImportKind, ImportRowStatus } from '../types/data-import'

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

export const importCommitErrorCodes = [
  'IMPORT_OWNER_CONTACT_NOT_FOUND',
  'IMPORT_PROPERTY_NOT_FOUND',
  'IMPORT_ROW_IN_PROGRESS',
  'CONTRACT_PROPERTY_HAS_ACTIVE_CONTRACT',
  'CONTRACT_PROPERTY_NOT_FOUND',
  'CONTRACT_GUARANTOR_PARTY_REQUIRED',
] as const

export const importRowStatusColors = {
  ready: 'info',
  invalid: 'error',
  created: 'success',
  existing: 'default',
  failed: 'error',
} as const satisfies Record<ImportRowStatus, 'info' | 'error' | 'success' | 'default'>

export const importInvalidatedDomains: Record<ImportKind, (keyof typeof queryDomainKeys)[]> = {
  contacts: ['crm', 'contracts'],
  properties: [
    'properties',
    'agenda',
    'team',
    'contracts',
    'marketplaceProperties',
    'crmProperties',
    'crmPublishedProperty',
    'dashboard',
    'financial',
    'maintenance',
  ],
  contracts: [
    'contracts',
    'properties',
    'crmOpportunities',
    'crmProperties',
    'financial',
    'agenda',
    'maintenance',
    'team',
    'dashboard',
  ],
}
