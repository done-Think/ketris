import type { SpreadsheetColumnDefinition } from '@shared/types/spreadsheet-import'

export const contactImportTypes = ['OWNER', 'RENTER'] as const

export const contactImportColumns = [
  { key: 'name', required: true },
  { key: 'email', required: true },
  { key: 'phone', required: false },
  { key: 'type', required: true },
  { key: 'notes', required: false },
] as const satisfies readonly SpreadsheetColumnDefinition[]
