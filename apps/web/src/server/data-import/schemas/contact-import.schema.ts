import '@server/openapi/zod-extend'
import { z } from 'zod'

import {
  crmEmailSchema,
  crmNameSchema,
  crmNotesSchema,
  crmPhoneSchema,
} from '@server/crm/public/contact-input-schemas'
import { validationRefinement } from '@server/shared/http/validation-messages'
import { contactImportTypes } from '@shared/contracts/imports/contact-import-columns'
import { hasOnlyPhoneCharacters } from '@shared/schemas/phone-schema'
import { spreadsheetLabels } from '../config/spreadsheet-labels'
import { matchesSpreadsheetLabel } from '../domain/spreadsheet-header'
import type { SpreadsheetLabels } from '../types/spreadsheet-column'
import { spreadsheetTextCellSchema } from './spreadsheet-cell.schema'
import {
  importCommitRequestSchema,
  importPreviewResponseSchema,
  importRowNumberSchema,
} from './import-result.schema'

const contactImportFields = z.object({
  name: spreadsheetTextCellSchema.pipe(crmNameSchema),
  email: spreadsheetTextCellSchema.pipe(crmEmailSchema),
  phone: crmPhoneSchema
    .refine(hasOnlyPhoneCharacters, validationRefinement('phoneInvalid'))
    .nullable(),
  type: z.enum(contactImportTypes),
  notes: crmNotesSchema.pipe(spreadsheetTextCellSchema).nullable(),
})

export const contactImportDataSchema = contactImportFields.strict().openapi('ContactImportData')

export const contactImportRowSchema = contactImportFields
  .extend({ rowNumber: importRowNumberSchema })
  .strict()
  .openapi('ContactImportRow')

const contactTypeLabels = Object.fromEntries(
  contactImportTypes.map((type) => [
    type,
    spreadsheetLabels((messages) => messages.values.contactType[type]),
  ]),
) as Record<(typeof contactImportTypes)[number], SpreadsheetLabels>

const blankToNull = (value: string) => (value.trim() === '' ? null : value)

export const contactImportSheetSchema = z
  .object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    type: z.string(),
    notes: z.string(),
  })
  .transform((values) => ({
    ...values,
    phone: blankToNull(values.phone),
    notes: blankToNull(values.notes),
    type:
      contactImportTypes.find(
        (type) =>
          type === values.type.trim().toUpperCase() ||
          matchesSpreadsheetLabel(values.type, contactTypeLabels[type]),
      ) ?? values.type,
  }))
  .pipe(contactImportDataSchema)

export const contactImportPreviewResponseSchema = importPreviewResponseSchema(
  contactImportDataSchema,
  'ContactImportPreviewResponse',
)

export const contactImportCommitRequestSchema = importCommitRequestSchema(
  contactImportRowSchema,
  'ContactImportCommitRequest',
)
