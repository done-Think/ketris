import { AppError } from '@server/shared/errors'
import type { ImportCommitResult, ImportRowOutcome } from '../types/import-result'

export async function commitImportRows<Row extends { rowNumber: number }>(
  rows: Row[],
  importRow: (row: Row) => Promise<Exclude<ImportRowOutcome, 'failed'>>,
): Promise<ImportCommitResult[]> {
  const results: ImportCommitResult[] = []
  for (const row of rows) {
    try {
      results.push({ rowNumber: row.rowNumber, outcome: await importRow(row), issues: [] })
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      results.push({
        rowNumber: row.rowNumber,
        outcome: 'failed',
        issues: [{ path: '', message: error.message, code: error.code }],
      })
    }
  }
  return results
}
