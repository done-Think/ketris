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
import { spreadsheetOptionLabels } from '../config/spreadsheet-labels'
import { resolveSpreadsheetOption } from '../domain/spreadsheet-header'
import { blankToNull, spreadsheetTextCellSchema } from './spreadsheet-cell.schema'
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

const contactTypeLabels = spreadsheetOptionLabels(
  contactImportTypes,
  (messages, type) => messages.values.contactType[type],
)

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
    type: resolveSpreadsheetOption(values.type, contactImportTypes, contactTypeLabels),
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
