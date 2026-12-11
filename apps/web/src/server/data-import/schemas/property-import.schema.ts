import '@server/openapi/zod-extend'
import { z } from 'zod'

import {
  createPropertyRequestSchema,
  propertyAddressInputSchema,
  propertyPurposeSchema,
  propertyTypeSchema,
} from '@server/properties/public/property-input-schemas'
import { validationRefinement } from '@server/shared/http/validation-messages'
import type { AppLocale } from '@/i18n/types/locale.types'
import { spreadsheetOptionLabels } from '../config/spreadsheet-labels'
import { resolveSpreadsheetOption } from '../domain/spreadsheet-header'
import {
  importCommitRequestSchema,
  importPreviewResponseSchema,
  importRowNumberSchema,
} from './import-result.schema'
import {
  blankToNull,
  spreadsheetCodeCellSchema,
  spreadsheetDecimalCellSchema,
  spreadsheetTextCellSchema,
} from './spreadsheet-cell.schema'

const property = createPropertyRequestSchema.shape
const address = propertyAddressInputSchema.shape
const text = <Output>(schema: z.ZodType<Output, z.ZodTypeDef, string>) =>
  spreadsheetTextCellSchema.pipe(schema)

const propertyImportFields = z.object({
  code: spreadsheetCodeCellSchema,
  title: text(property.title),
  purpose: propertyPurposeSchema,
  type: propertyTypeSchema,
  price: property.price,
  rentalPrice: z.number().nonnegative().nullable(),
  condoFee: z.number().nonnegative().nullable(),
  propertyTax: z.number().nonnegative().nullable(),
  bedrooms: z.number().int().nonnegative().nullable(),
  bathrooms: z.number().int().nonnegative().nullable(),
  parkingSpots: z.number().int().nonnegative().nullable(),
  areaSqm: z.number().nonnegative().nullable(),
  street: text(address.street),
  number: text(address.number),
  complement: z.string().trim().min(1).pipe(spreadsheetTextCellSchema).nullable(),
  neighborhood: text(address.neighborhood),
  city: text(address.city),
  state: address.state,
  zipCode: address.zipCode,
  ownerEmail: z.string().trim().toLowerCase().email().pipe(spreadsheetTextCellSchema).nullable(),
  description: z.string().trim().min(1).max(10000).pipe(spreadsheetTextCellSchema).nullable(),
})

const rentalPriceOnlyForBoth = (value: { purpose: string; rentalPrice: number | null }) =>
  value.rentalPrice === null || value.purpose === 'BOTH'
const rentalPriceIssue = {
  path: ['rentalPrice'],
  ...validationRefinement('spreadsheetRentalPriceOnlyForBoth'),
}

export const propertyImportDataSchema = propertyImportFields
  .strict()
  .refine(rentalPriceOnlyForBoth, rentalPriceIssue)
  .openapi('PropertyImportData')

export const propertyImportRowSchema = propertyImportFields
  .extend({ rowNumber: importRowNumberSchema })
  .strict()
  .refine(rentalPriceOnlyForBoth, rentalPriceIssue)
  .openapi('PropertyImportRow')

const purposeLabels = spreadsheetOptionLabels(
  propertyPurposeSchema.options,
  (messages, purpose) => messages.values.propertyPurpose[purpose],
)
const typeLabels = spreadsheetOptionLabels(
  propertyTypeSchema.options,
  (messages, type) => messages.values.propertyType[type],
)
export function propertyImportSheetSchema(locale: AppLocale) {
  const field = propertyImportFields.shape
  const cell = z.string()
  const decimal = spreadsheetDecimalCellSchema(locale)
  const optionalDecimal = cell.transform(blankToNull).pipe(decimal.nullable())
  const optionalText = cell.transform(blankToNull)
  return z
    .object({
      code: cell.pipe(field.code),
      title: cell.pipe(field.title),
      purpose: cell
        .transform((value) =>
          resolveSpreadsheetOption(value, propertyPurposeSchema.options, purposeLabels),
        )
        .pipe(field.purpose),
      type: cell
        .transform((value) =>
          resolveSpreadsheetOption(value, propertyTypeSchema.options, typeLabels),
        )
        .pipe(field.type),
      price: decimal.pipe(field.price),
      rentalPrice: optionalDecimal.pipe(field.rentalPrice),
      condoFee: optionalDecimal.pipe(field.condoFee),
      propertyTax: optionalDecimal.pipe(field.propertyTax),
      bedrooms: optionalDecimal.pipe(field.bedrooms),
      bathrooms: optionalDecimal.pipe(field.bathrooms),
      parkingSpots: optionalDecimal.pipe(field.parkingSpots),
      areaSqm: optionalDecimal.pipe(field.areaSqm),
      street: cell.pipe(field.street),
      number: cell.pipe(field.number),
      complement: optionalText.pipe(field.complement),
      neighborhood: cell.pipe(field.neighborhood),
      city: cell.pipe(field.city),
      state: cell.pipe(field.state),
      zipCode: cell.pipe(field.zipCode),
      ownerEmail: optionalText.pipe(field.ownerEmail),
      description: optionalText.pipe(field.description),
    })
    .refine(rentalPriceOnlyForBoth, rentalPriceIssue)
}

export const propertyImportPreviewResponseSchema = importPreviewResponseSchema(
  propertyImportDataSchema,
  'PropertyImportPreviewResponse',
)

export const propertyImportCommitRequestSchema = importCommitRequestSchema(
  propertyImportRowSchema,
  'PropertyImportCommitRequest',
)
