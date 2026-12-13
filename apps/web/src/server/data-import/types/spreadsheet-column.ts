import type { AppLocale } from '@/i18n/types/locale.types'
import type { SpreadsheetColumnDefinition } from '@shared/types/spreadsheet-import'

export type SpreadsheetLabels = Record<AppLocale, string>

export interface SpreadsheetColumn<
  Key extends string = string,
> extends SpreadsheetColumnDefinition<Key> {
  headers: SpreadsheetLabels
}

export type SpreadsheetImportKind = 'contacts' | 'properties' | 'contracts'
