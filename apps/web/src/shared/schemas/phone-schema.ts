import { z } from 'zod'

import type { SchemaMessageTranslator } from '@shared/types'
import { digitsOnly } from '@shared/lib/utils/digits'

export function isValidPhone(value: string): boolean {
  const digits = digitsOnly(value)
  return digits.length === 10 || digits.length === 11
}

export function hasOnlyPhoneCharacters(value: string): boolean {
  return /^[\d\s()+.-]+$/.test(value)
}

export function createPhoneSchema(t: SchemaMessageTranslator<'phoneInvalid' | 'phoneRequired'>) {
  return z.string().trim().min(1, t('phoneRequired')).refine(isValidPhone, t('phoneInvalid'))
}
