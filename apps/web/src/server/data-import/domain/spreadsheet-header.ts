import type { AppLocale } from '@/i18n/types/locale.types'
import type { SpreadsheetColumn, SpreadsheetLabels } from '../types/spreadsheet-column'
import { SpreadsheetColumnsMissingError } from './errors'

export function normalizeSpreadsheetLabel(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function matchesSpreadsheetLabel(text: string, labels: SpreadsheetLabels): boolean {
  const normalized = normalizeSpreadsheetLabel(text)
  return Object.values(labels).some((label) => normalizeSpreadsheetLabel(label) === normalized)
}

export function resolveSpreadsheetOption<Option extends string>(
  value: string,
  options: readonly Option[],
  labels: Record<Option, SpreadsheetLabels>,
): string {
  return (
    options.find(
      (option) =>
        option === value.trim().toUpperCase() || matchesSpreadsheetLabel(value, labels[option]),
    ) ?? value
  )
}

export function spreadsheetColumnKey(issuePath: string): string {
  return issuePath.replace(/\.(\w)/g, (_match, letter: string) => letter.toUpperCase())
}

export function resolveSpreadsheetColumns<Key extends string>(
  headers: string[],
  columns: readonly SpreadsheetColumn<Key>[],
  locale: AppLocale,
): Map<Key, number> {
  const positions = new Map<Key, number>()
  for (const column of columns) {
    const index = headers.findIndex((header) => matchesSpreadsheetLabel(header, column.headers))
    if (index >= 0) positions.set(column.key, index)
  }
  const missing = columns.filter((column) => column.required && !positions.has(column.key))
  if (missing.length > 0)
    throw new SpreadsheetColumnsMissingError(missing.map((column) => column.headers[locale]))
  return positions
}
