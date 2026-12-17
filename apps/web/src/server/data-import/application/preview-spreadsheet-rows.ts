import type { z } from 'zod'

import type { AppLocale } from '@/i18n/types/locale.types'
import { localizeZodIssues } from '@server/shared/http/validation-issues'
import { validationMessage } from '@server/shared/http/validation-messages'
import { readCsv } from '../domain/csv-reader'
import { resolveSpreadsheetColumns, spreadsheetColumnKey } from '../domain/spreadsheet-header'
import type { ImportPreviewRow, SpreadsheetUniqueColumn } from '../types/import-result'
import type { SpreadsheetColumn } from '../types/spreadsheet-column'

export function previewSpreadsheetRows<Key extends string, Data>(
  body: Uint8Array,
  columns: readonly SpreadsheetColumn<Key>[],
  schema: z.ZodType<Data, z.ZodTypeDef, Record<Key, string>>,
  unique: SpreadsheetUniqueColumn<Key, Data>,
  labelKeys: readonly Key[],
  locale: AppLocale,
): ImportPreviewRow<Data>[] {
  const table = readCsv(body)
  const positions = resolveSpreadsheetColumns(table.headers, columns, locale)
  const firstRowByKey = new Map<string, number>()
  return table.rows.map(({ rowNumber, cells }) => {
    const values = Object.fromEntries(
      columns.map((column) => [column.key, cells[positions.get(column.key) ?? -1] ?? '']),
    ) as Record<Key, string>
    const label = labelKeys
      .map((key) => values[key].trim())
      .filter(Boolean)
      .join(' · ')
    const parsed = schema.safeParse(values)
    if (!parsed.success)
      return {
        rowNumber,
        label,
        data: null,
        issues: localizeZodIssues(parsed.error.issues, locale).map(({ path, message }) => ({
          path: spreadsheetColumnKey(path),
          message,
        })),
      }
    const key = unique.value(parsed.data)
    const firstRow = firstRowByKey.get(key)
    if (firstRow !== undefined)
      return {
        rowNumber,
        label,
        data: null,
        issues: [
          {
            path: unique.key,
            message: validationMessage(locale, 'spreadsheetDuplicateRow', { rowNumber: firstRow }),
          },
        ],
      }
    firstRowByKey.set(key, rowNumber)
    return { rowNumber, label, data: parsed.data, issues: [] }
  })
}
