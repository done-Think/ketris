import en from '@/i18n/messages/en-US/imports.json'
import es from '@/i18n/messages/es-ES/imports.json'
import pt from '@/i18n/messages/pt-BR/imports.json'
import type { SpreadsheetColumnDefinition } from '@shared/types/spreadsheet-import'
import type {
  SpreadsheetColumn,
  SpreadsheetImportKind,
  SpreadsheetLabels,
} from '../types/spreadsheet-column'

const catalogs = { 'pt-BR': pt, 'en-US': en, 'es-ES': es }

export function spreadsheetLabels(read: (messages: typeof pt) => string): SpreadsheetLabels {
  return {
    'pt-BR': read(catalogs['pt-BR']),
    'en-US': read(catalogs['en-US']),
    'es-ES': read(catalogs['es-ES']),
  }
}

export function spreadsheetOptionLabels<Option extends string>(
  options: readonly Option[],
  read: (messages: typeof pt, option: Option) => string,
): Record<Option, SpreadsheetLabels> {
  return Object.fromEntries(
    options.map((option) => [option, spreadsheetLabels((messages) => read(messages, option))]),
  ) as Record<Option, SpreadsheetLabels>
}

export function spreadsheetColumns<Key extends string>(
  kind: SpreadsheetImportKind,
  definitions: readonly SpreadsheetColumnDefinition<Key>[],
): SpreadsheetColumn<Key>[] {
  return definitions.map((definition) => ({
    ...definition,
    headers: spreadsheetLabels(
      (messages) => (messages.columns[kind] as Record<string, string>)[definition.key],
    ),
  }))
}
