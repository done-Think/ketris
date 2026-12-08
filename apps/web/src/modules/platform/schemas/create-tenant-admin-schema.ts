import { z } from 'zod'

import { createNewPasswordSchema } from '@shared/schemas/new-password-schema'
import type { SchemaMessageTranslator } from '@shared/types'

export function createTenantAdminSchema(
  t: SchemaMessageTranslator<
    | 'emailInvalid'
    | 'emailRequired'
    | 'nameRequired'
    | 'passwordConfirmationRequired'
    | 'passwordTooLong'
    | 'passwordTooShort'
    | 'passwordsDoNotMatch'
  >,
) {
  return z
    .object({
      name: z.string().min(1, t('nameRequired')),
      email: z.string().min(1, t('emailRequired')).email(t('emailInvalid')),
      password: createNewPasswordSchema(t),
      confirmPassword: z.string().min(1, t('passwordConfirmationRequired')),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: t('passwordsDoNotMatch'),
      path: ['confirmPassword'],
    })
}
