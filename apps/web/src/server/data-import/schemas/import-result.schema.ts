import '@server/openapi/zod-extend'
import { z } from 'zod'

import { spreadsheetMaxRows } from '@shared/contracts/imports/spreadsheet-limits'

export const spreadsheetUploadRequestSchema = z
  .object({
    file: z.string().openapi({
      format: 'binary',
      description: `Planilha CSV (separador ; ou ,, UTF-8 ou Windows-1252) com até 2 MiB e ${spreadsheetMaxRows} linhas.`,
    }),
  })
  .openapi('SpreadsheetUploadRequest')

export const importRowIssueSchema = z
  .object({ path: z.string(), message: z.string() })
  .openapi('ImportRowIssue')

export const importRowNumberSchema = z.number().int().min(2)

export function importPreviewResponseSchema<Data extends z.ZodTypeAny>(data: Data, name: string) {
  return z
    .object({
      rows: z.array(
        z.object({
          rowNumber: importRowNumberSchema,
          label: z.string(),
          data: data.nullable(),
          issues: z.array(importRowIssueSchema),
        }),
      ),
    })
    .openapi(name)
}
