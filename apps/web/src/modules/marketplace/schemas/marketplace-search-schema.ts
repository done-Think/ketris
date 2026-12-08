import { z } from 'zod'

import { marketplacePropertyTypes } from '../config/property-types'
import type { SchemaMessageTranslator } from '@shared/types'

const createNumericTextSchema = (
  t: SchemaMessageTranslator<'numberTooLong' | 'numbersOnly'>,
  maxLength: number,
  decimal = false,
) =>
  z
    .string()
    .trim()
    .max(maxLength, t('numberTooLong'))
    .regex(decimal ? /^(?:\d+(?:\.\d{0,2})?)?$/ : /^\d*$/, t('numbersOnly'))

export function createSearchResultsFiltersFormSchema(
  t: SchemaMessageTranslator<'numberTooLong' | 'numbersOnly' | 'optionInvalid'>,
) {
  return z.object({
    propertyType: z.enum(marketplacePropertyTypes).nullable(),
    priceOption: z.number().int().min(0, t('optionInvalid')).max(2, t('optionInvalid')),
    customMaxPrice: createNumericTextSchema(t, 15, true),
    bedroomOption: z.number().int().min(0, t('optionInvalid')).max(2, t('optionInvalid')),
    areaOption: z.number().int().min(0, t('optionInvalid')).max(2, t('optionInvalid')),
    customMinArea: createNumericTextSchema(t, 8),
    onlyWithParking: z.boolean(),
  })
}
