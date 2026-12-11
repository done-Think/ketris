import { z } from 'zod'

import type { AppLocale } from '@/i18n/types/locale.types'
import { validationRefinement } from '@server/shared/http/validation-messages'
import { startsLikeSpreadsheetFormula } from '@server/shared/spreadsheet/spreadsheet-formula'
import { parseLocalizedMoney } from '@shared/lib/utils/localized-money'
import { parseSpreadsheetDate } from '../domain/spreadsheet-date'

export function blankToNull(value: string): string | null {
  return value.trim() === '' ? null : value
}

export const spreadsheetTextCellSchema = z
  .string()
  .trim()
  .refine(
    (value) => !startsLikeSpreadsheetFormula(value),
    validationRefinement('spreadsheetFormulaNotAllowed'),
  )

export const spreadsheetCodeCellSchema = spreadsheetTextCellSchema.pipe(z.string().min(1).max(100))

export function spreadsheetDecimalCellSchema(locale: AppLocale) {
  return z
    .string()
    .trim()
    .transform((value, context) => {
      const parsed = parseLocalizedMoney(value, locale)
      if (parsed !== null) return parsed
      context.addIssue({
        code: z.ZodIssueCode.custom,
        ...validationRefinement('spreadsheetNumberInvalid'),
      })
      return z.NEVER
    })
}

export function spreadsheetDateCellSchema(locale: AppLocale) {
  return z
    .string()
    .trim()
    .transform((value, context) => {
      const parsed = parseSpreadsheetDate(value, locale)
      if (parsed) return parsed
      context.addIssue({
        code: z.ZodIssueCode.custom,
        ...validationRefinement('spreadsheetDateInvalid'),
      })
      return z.NEVER
    })
}
