import { z } from 'zod'

import {
  LATE_FEE_RATE_MAX,
  MONTHLY_INTEREST_RATE_MAX,
} from '@shared/contracts/financial/late-fee-rates'
import type { SchemaMessageTranslator } from '@shared/types'

type RateLimitKey = 'rateInvalid' | 'lateFeeRateTooHigh' | 'monthlyInterestRateTooHigh'

const rateTextPattern = /^\d+(?:[.,]\d{1,2})?$/

export function parseRateText(text: string): number | null {
  const value = text.trim()
  if (!value) return null
  return rateTextPattern.test(value) ? Number(value.replace(',', '.')) : Number.NaN
}

export function rateToText(rate: number | null, locale: string): string {
  if (rate === null) return ''
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(
    rate,
  )
}

function rateTextSchema(
  max: number,
  tooHighMessage: string,
  invalidMessage: string,
  requiredMessage: string | null,
) {
  return z.string().superRefine((text, context) => {
    const rate = parseRateText(text)
    const message =
      rate === null
        ? requiredMessage
        : Number.isNaN(rate)
          ? invalidMessage
          : rate > max
            ? tooHighMessage
            : null
    if (message) context.addIssue({ code: z.ZodIssueCode.custom, message })
  })
}

function rateTextSchemas(t: SchemaMessageTranslator<RateLimitKey>, requiredMessage: string | null) {
  return {
    lateFeeRate: rateTextSchema(
      LATE_FEE_RATE_MAX,
      t('lateFeeRateTooHigh'),
      t('rateInvalid'),
      requiredMessage,
    ),
    monthlyInterestRate: rateTextSchema(
      MONTHLY_INTEREST_RATE_MAX,
      t('monthlyInterestRateTooHigh'),
      t('rateInvalid'),
      requiredMessage,
    ),
  }
}

export function createOptionalRateTextSchemas(t: SchemaMessageTranslator<RateLimitKey>) {
  return rateTextSchemas(t, null)
}

export function createRequiredRateTextSchemas(
  t: SchemaMessageTranslator<RateLimitKey | 'rateRequired'>,
) {
  return rateTextSchemas(t, t('rateRequired'))
}
