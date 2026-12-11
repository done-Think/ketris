import '@server/openapi/zod-extend'
import { z } from 'zod'

import { importRowOutcomes } from '@shared/contracts/imports/import-outcomes'
import {
  importCommitMaxRows,
  spreadsheetMaxRows,
} from '@shared/contracts/imports/spreadsheet-limits'

export const spreadsheetUploadRequestSchema = z
  .object({
    file: z.string().openapi({
      format: 'binary',
      description: `Planilha CSV (separador ; ou ,, UTF-8 ou Windows-1252) com até 2 MiB e ${spreadsheetMaxRows} linhas.`,
    }),
  })
  .openapi('SpreadsheetUploadRequest')

export const importRowIssueSchema = z
  .object({ path: z.string(), message: z.string(), code: z.string().optional() })
  .openapi('ImportRowIssue')

export const importRowNumberSchema = z
  .number()
  .int()
  .min(2)
  .max(spreadsheetMaxRows + 1)

export function importPreviewResponseSchema<Data extends z.ZodTypeAny>(data: Data, name: string) {
  return z
    .object({
      rows: z.array(
        z.object({
          rowNumber: importRowNumberSchema,
          data: data.nullable(),
          issues: z.array(importRowIssueSchema),
        }),
      ),
    })
    .openapi(name)
}

export function importCommitRequestSchema<Row extends z.ZodTypeAny>(row: Row, name: string) {
  return z
    .object({ rows: z.array(row).min(1).max(importCommitMaxRows) })
    .strict()
    .openapi(name)
}

export const importCommitResponseSchema = z
  .object({
    results: z.array(
      z.object({
        rowNumber: importRowNumberSchema,
        outcome: z.enum(importRowOutcomes),
        issues: z.array(importRowIssueSchema),
      }),
    ),
  })
  .openapi('ImportCommitResponse')
