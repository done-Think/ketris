import '@server/openapi/zod-extend'
import { authenticatedUserResponseSchema } from '@server/auth/schemas/user.schema'
import { z } from 'zod'

import { createNewPasswordSchema } from '@shared/schemas/new-password-schema'

export const createTenantAdminRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120).openapi({ example: 'Admin da Imobiliária' }),
    email: z.string().trim().max(254).email().openapi({ example: 'admin@imobiliaria.dev' }),
    password: createNewPasswordSchema((key) =>
      key === 'passwordTooLong'
        ? 'Senha muito longa. Use menos caracteres.'
        : 'Senha deve ter pelo menos 8 caracteres.',
    ).openapi({ example: 'trocar-em-desenvolvimento' }),
  })
  .strict()
  .openapi('CreateTenantAdminRequest')

export const createTenantAdminResponseSchema = z
  .object({
    user: authenticatedUserResponseSchema,
  })
  .openapi('CreateTenantAdminResponse')
